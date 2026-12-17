"""Дастархон — QR restaurant backend (FastAPI + SQLite).

Run:  uvicorn main:app --reload --port 8000
"""
import asyncio, datetime as dt, hashlib, hmac, os, random, secrets, shutil
from pathlib import Path
from typing import Optional

import jwt
from fastapi import Depends, FastAPI, File, HTTPException, UploadFile, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, String, create_engine, func, select
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column, relationship, sessionmaker

BASE = Path(__file__).parent
DATA = Path(os.environ.get("DATA_DIR", str(BASE))); DATA.mkdir(parents=True, exist_ok=True)
UPLOADS = DATA / "uploads"; UPLOADS.mkdir(exist_ok=True)
SECRET = os.environ.get("DASTARKHON_SECRET", "change-me-in-production-please-32+chars")
engine = create_engine(f"sqlite:///{DATA / 'dastarkhon.db'}", connect_args={"check_same_thread": False})
SessionLocal = sessionmaker(engine, expire_on_commit=False)
now = lambda: dt.datetime.utcnow()


class Base(DeclarativeBase): pass


class User(Base):
    __tablename__ = "users"
    id: Mapped[int] = mapped_column(primary_key=True)
    username: Mapped[str] = mapped_column(String, unique=True)
    password_hash: Mapped[str] = mapped_column(String)
    role: Mapped[str] = mapped_column(String)  # admin|cashier|chef|waiter
    name: Mapped[str] = mapped_column(String, default="")
    active: Mapped[bool] = mapped_column(Boolean, default=True)


class Category(Base):
    __tablename__ = "categories"
    id: Mapped[int] = mapped_column(primary_key=True)
    name_tg: Mapped[str] = mapped_column(String); name_ru: Mapped[str] = mapped_column(String); name_en: Mapped[str] = mapped_column(String)
    visible: Mapped[bool] = mapped_column(Boolean, default=True)
    sort: Mapped[int] = mapped_column(Integer, default=0)
    dishes: Mapped[list["Dish"]] = relationship(back_populates="category")


class Dish(Base):
    __tablename__ = "dishes"
    id: Mapped[int] = mapped_column(primary_key=True)
    category_id: Mapped[int] = mapped_column(ForeignKey("categories.id"))
    name_tg: Mapped[str] = mapped_column(String); name_ru: Mapped[str] = mapped_column(String); name_en: Mapped[str] = mapped_column(String)
    price: Mapped[float] = mapped_column(Float)
    weight: Mapped[int] = mapped_column(Integer, default=250)
    minutes: Mapped[int] = mapped_column(Integer, default=15)
    available: Mapped[bool] = mapped_column(Boolean, default=True)
    visible: Mapped[bool] = mapped_column(Boolean, default=True)
    image: Mapped[Optional[str]] = mapped_column(String, nullable=True)  # /uploads/xxx.jpg
    art: Mapped[str] = mapped_column(String, default="plate|#E9A93B|#C2410C|#FDE68A")
    description_tg: Mapped[str] = mapped_column(String, default="")
    description_ru: Mapped[str] = mapped_column(String, default="")
    description_en: Mapped[str] = mapped_column(String, default="")
    ingredients_tg: Mapped[str] = mapped_column(String, default="")
    ingredients_ru: Mapped[str] = mapped_column(String, default="")
    ingredients_en: Mapped[str] = mapped_column(String, default="")  # fallback illustration
    category: Mapped[Category] = relationship(back_populates="dishes")


class RTable(Base):
    __tablename__ = "tables"
    id: Mapped[int] = mapped_column(primary_key=True)
    number: Mapped[int] = mapped_column(Integer, unique=True)
    seats: Mapped[int] = mapped_column(Integer, default=4)
    zone: Mapped[str] = mapped_column(String, default="hall")


class Order(Base):
    __tablename__ = "orders"
    id: Mapped[int] = mapped_column(primary_key=True)
    token: Mapped[str] = mapped_column(String, default=lambda: secrets.token_urlsafe(8))
    table_number: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    type: Mapped[str] = mapped_column(String, default="dine")  # dine|take|delivery
    status: Mapped[str] = mapped_column(String, default="new")  # new|cooking|ready|served|paid
    note: Mapped[str] = mapped_column(String, default="")
    name: Mapped[str] = mapped_column(String, default=""); phone: Mapped[str] = mapped_column(String, default=""); address: Mapped[str] = mapped_column(String, default="")
    created_at: Mapped[dt.datetime] = mapped_column(DateTime, default=now)
    paid_at: Mapped[Optional[dt.datetime]] = mapped_column(DateTime, nullable=True)
    method: Mapped[Optional[str]] = mapped_column(String, nullable=True)
    discount: Mapped[float] = mapped_column(Float, default=0)
    items: Mapped[list["OrderItem"]] = relationship(back_populates="order", cascade="all, delete-orphan")

    @property
    def total(self): return sum(i.price * i.qty for i in self.items)


class OrderItem(Base):
    __tablename__ = "order_items"
    id: Mapped[int] = mapped_column(primary_key=True)
    order_id: Mapped[int] = mapped_column(ForeignKey("orders.id"))
    dish_id: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    name_tg: Mapped[str] = mapped_column(String); name_ru: Mapped[str] = mapped_column(String); name_en: Mapped[str] = mapped_column(String)
    price: Mapped[float] = mapped_column(Float); qty: Mapped[int] = mapped_column(Integer)
    order: Mapped[Order] = relationship(back_populates="items")


class Call(Base):
    """help | water | bill (from guests/waiters) | ready | new (system alerts) | kitchen (waiter -> chef)"""
    __tablename__ = "calls"
    id: Mapped[int] = mapped_column(primary_key=True)
    type: Mapped[str] = mapped_column(String)
    table_number: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    order_id: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    text: Mapped[str] = mapped_column(String, default="")
    created_at: Mapped[dt.datetime] = mapped_column(DateTime, default=now)
    done: Mapped[bool] = mapped_column(Boolean, default=False)


Base.metadata.create_all(engine)

# Safe SQLite migration
import sqlite3
with sqlite3.connect(BASE / "dastarkhon.db") as conn:
    existing = {row[1] for row in conn.execute("PRAGMA table_info(dishes)")}
    for column in (
        "description_tg", "description_ru", "description_en",
        "ingredients_tg", "ingredients_ru", "ingredients_en"
    ):
        if column not in existing:
            conn.execute(
                f'ALTER TABLE dishes ADD COLUMN "{column}" VARCHAR NOT NULL DEFAULT ""'
            )


# ---------- auth ----------
def hash_pw(pw: str, salt: Optional[str] = None) -> str:
    salt = salt or secrets.token_hex(8)
    return salt + "$" + hashlib.pbkdf2_hmac("sha256", pw.encode(), salt.encode(), 120_000).hex()


def check_pw(pw: str, stored: str) -> bool:
    salt = stored.split("$")[0]
    return hmac.compare_digest(hash_pw(pw, salt), stored)


bearer = HTTPBearer(auto_error=False)


def db():
    with SessionLocal() as s:
        yield s


def current(role_list: tuple):
    def dep(cred: Optional[HTTPAuthorizationCredentials] = Depends(bearer), s: Session = Depends(db)) -> User:
        if not cred: raise HTTPException(401, "Login required")
        try: data = jwt.decode(cred.credentials, SECRET, algorithms=["HS256"])
        except jwt.PyJWTError: raise HTTPException(401, "Invalid or expired token")
        u = s.get(User, data["uid"])
        if not u or not u.active: raise HTTPException(401, "User disabled")
        if role_list and u.role not in role_list and u.role != "admin": raise HTTPException(403, "Not allowed for your role")
        return u
    return dep


# ---------- realtime ----------
class Hub:
    def __init__(self): self.clients: set[WebSocket] = set()
    async def push(self, what="changed"):
        for c in list(self.clients):
            try: await c.send_text(what)
            except Exception: self.clients.discard(c)
hub = Hub()

app = FastAPI(title="Dastarkhon API")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])
app.mount("/uploads", StaticFiles(directory=UPLOADS), name="uploads")


@app.websocket("/ws")
async def ws(sock: WebSocket):
    await sock.accept(); hub.clients.add(sock)
    try:
        while True: await sock.receive_text()
    except WebSocketDisconnect: hub.clients.discard(sock)


# ---------- serializers ----------
def dish_out(d: Dish):
    return dict(
        id=d.id, category_id=d.category_id,
        n=[d.name_tg, d.name_ru, d.name_en],
        price=d.price, weight=d.weight, minutes=d.minutes,
        available=d.available, visible=d.visible,
        image=d.image, art=d.art.split("|"),
        description=[d.description_tg, d.description_ru, d.description_en],
        ingredients=[d.ingredients_tg, d.ingredients_ru, d.ingredients_en],
    )


def cat_out(c: Category): return dict(id=c.id, n=[c.name_tg, c.name_ru, c.name_en], visible=c.visible, sort=c.sort)


def order_out(o: Order, public=False):
    r = dict(id=o.id, table=o.table_number, type=o.type, status=o.status, note=o.note, name=o.name, phone=o.phone, address=o.address, created_at=o.created_at.isoformat() + "Z", total=o.total, method=o.method, discount=o.discount,
             items=[dict(dish_id=i.dish_id, n=[i.name_tg, i.name_ru, i.name_en], price=i.price, qty=i.qty) for i in o.items])
    if public: r.pop("phone"); r.pop("address")
    return r


def table_status(s: Session, number: int):
    os_ = s.scalars(select(Order).where(Order.table_number == number, Order.status != "paid")).all()
    calls = s.scalars(select(Call).where(Call.table_number == number, Call.done == False)).all()  # noqa: E712
    if os_ and any(c.type == "bill" for c in calls): return "bill", os_
    if any(c.type in ("help", "water") for c in calls): return "attn", os_
    if not os_: return "free", os_
    if any(o.status == "ready" for o in os_): return "ready", os_
    if any(o.status in ("new", "cooking") for o in os_): return "cook", os_
    return "dining", os_


# ---------- auth routes ----------
class LoginIn(BaseModel): username: str; password: str


@app.post("/api/auth/login")
def login(b: LoginIn, s: Session = Depends(db)):
    u = s.scalar(select(User).where(User.username == b.username.strip().lower()))
    if not u or not u.active or not check_pw(b.password, u.password_hash): raise HTTPException(401, "Wrong login or password")
    tok = jwt.encode({"uid": u.id, "role": u.role, "exp": now() + dt.timedelta(hours=12)}, SECRET, algorithm="HS256")
    return dict(token=tok, user=dict(id=u.id, username=u.username, role=u.role, name=u.name))


@app.get("/api/auth/me")
def me(u: User = Depends(current(()))): return dict(id=u.id, username=u.username, role=u.role, name=u.name)


# ---------- public: menu, tables, orders, calls ----------
@app.get("/api/menu")
def menu(s: Session = Depends(db)):
    cats = s.scalars(select(Category).order_by(Category.sort, Category.id)).all()
    ds = s.scalars(select(Dish)).all()
    return dict(categories=[cat_out(c) for c in cats], dishes=[dish_out(d) for d in ds])


@app.get("/api/public/tables")
def public_tables(s: Session = Depends(db)):
    return [dict(number=t.number, seats=t.seats, zone=t.zone, status=table_status(s, t.number)[0]) for t in s.scalars(select(RTable).order_by(RTable.number))]


class ItemIn(BaseModel): dish_id: int; qty: int


class OrderIn(BaseModel):
    table_number: Optional[int] = None
    type: str = "dine"
    items: list[ItemIn]
    note: str = ""; name: str = ""; phone: str = ""; address: str = ""


@app.post("/api/orders")
async def create_order(b: OrderIn, s: Session = Depends(db), cred: Optional[HTTPAuthorizationCredentials] = Depends(bearer)):
    if not b.items: raise HTTPException(400, "Empty order")
    if b.type == "dine" and not b.table_number: raise HTTPException(400, "Table required")
    if b.type in ("take", "delivery") and b.table_number is None and (not b.name.strip() or not b.phone.strip()): raise HTTPException(400, "Name and phone required")
    if b.type == "delivery" and not b.address.strip(): raise HTTPException(400, "Address required")
    o = Order(table_number=b.table_number, type=b.type, note=b.note[:300], name=b.name[:80], phone=b.phone[:40], address=b.address[:200])
    for it in b.items:
        d = s.get(Dish, it.dish_id)
        if not d or not d.available or it.qty < 1 or it.qty > 50: raise HTTPException(400, f"Dish {it.dish_id} unavailable")
        o.items.append(OrderItem(dish_id=d.id, name_tg=d.name_tg, name_ru=d.name_ru, name_en=d.name_en, price=d.price, qty=it.qty))
    s.add(o); s.flush()
    if o.table_number: s.add(Call(type="new", table_number=o.table_number, order_id=o.id))
    s.commit(); await hub.push()
    return dict(**order_out(o), token=o.token)


@app.get("/api/orders/{oid}/track")
def track(oid: int, token: str, s: Session = Depends(db)):
    o = s.get(Order, oid)
    if not o or o.token != token: raise HTTPException(404, "Not found")
    return order_out(o, public=True)


class CallIn(BaseModel): type: str; table_number: int; text: str = ""


@app.post("/api/calls")
async def create_call(b: CallIn, s: Session = Depends(db)):
    if b.type not in ("help", "water", "bill"): raise HTTPException(400, "Bad type")
    if not s.scalar(select(RTable).where(RTable.number == b.table_number)): raise HTTPException(404, "No such table")
    if b.type == "bill" and not s.scalars(select(Order).where(Order.table_number == b.table_number, Order.status != "paid")).first(): b.type = "help"
    if not s.scalar(select(Call).where(Call.table_number == b.table_number, Call.type == b.type, Call.done == False)):  # noqa: E712
        s.add(Call(type=b.type, table_number=b.table_number, text=b.text[:200])); s.commit(); await hub.push()
    return {"ok": True}


# ---------- staff: floor, orders, calls ----------
STAFF = current(("waiter", "cashier", "chef"))


@app.get("/api/floor")
def floor(s: Session = Depends(db), u: User = Depends(STAFF)):
    out = []
    for t in s.scalars(select(RTable).order_by(RTable.number)):
        st, os_ = table_status(s, t.number)
        out.append(dict(number=t.number, seats=t.seats, zone=t.zone, status=st, total=sum(o.total for o in os_), since=(min(o.created_at for o in os_).isoformat() + "Z") if os_ else None, orders=len(os_)))
    return out


@app.get("/api/orders")
def active_orders(s: Session = Depends(db), u: User = Depends(STAFF)):
    return [order_out(o) for o in s.scalars(select(Order).where(Order.status != "paid").order_by(Order.created_at))]


class StatusIn(BaseModel): status: str


ALLOWED = {"chef": {"cooking", "ready", "served"}, "waiter": {"served"}, "cashier": {"served"}}


@app.patch("/api/orders/{oid}/status")
async def set_status(oid: int, b: StatusIn, s: Session = Depends(db), u: User = Depends(STAFF)):
    o = s.get(Order, oid)
    if not o: raise HTTPException(404)
    if u.role != "admin" and b.status not in ALLOWED[u.role]: raise HTTPException(403, "Not allowed")
    if b.status not in ("cooking", "ready", "served"): raise HTTPException(400, "Bad status")
    o.status = b.status
    if b.status == "ready": s.add(Call(type="ready", table_number=o.table_number, order_id=o.id))
    if b.status == "served":
        for c in s.scalars(select(Call).where(Call.order_id == o.id, Call.type == "ready")): c.done = True
    s.commit(); await hub.push(); return order_out(o)


@app.post("/api/waiter/orders")
async def waiter_order(b: OrderIn, s: Session = Depends(db), u: User = Depends(current(("waiter",)))):
    return await create_order(b, s, None)


@app.get("/api/calls")
def list_calls(s: Session = Depends(db), u: User = Depends(STAFF)):
    q = select(Call).order_by(Call.created_at.desc()).limit(60)
    return [dict(id=c.id, type=c.type, table=c.table_number, order_id=c.order_id, text=c.text, at=c.created_at.isoformat() + "Z", done=c.done) for c in s.scalars(q)]


@app.patch("/api/calls/{cid}/done")
async def call_done(cid: int, s: Session = Depends(db), u: User = Depends(STAFF)):
    c = s.get(Call, cid)
    if not c: raise HTTPException(404)
    c.done = True; s.commit(); await hub.push(); return {"ok": True}


@app.post("/api/waiter/bill/{table}")
async def request_bill(table: int, s: Session = Depends(db), u: User = Depends(current(("waiter",)))):
    return await create_call(CallIn(type="bill", table_number=table), s)


@app.post("/api/waiter/resolve/{table}")
async def resolve_table(table: int, s: Session = Depends(db), u: User = Depends(current(("waiter",)))):
    for c in s.scalars(select(Call).where(Call.table_number == table, Call.done == False, Call.type.in_(("help", "water")))): c.done = True  # noqa: E712
    s.commit(); await hub.push(); return {"ok": True}


@app.post("/api/waiter/serve/{table}")
async def serve_table(table: int, s: Session = Depends(db), u: User = Depends(current(("waiter",)))):
    for o in s.scalars(select(Order).where(Order.table_number == table, Order.status == "ready")):
        o.status = "served"
        for c in s.scalars(select(Call).where(Call.order_id == o.id, Call.type == "ready")): c.done = True
    s.commit(); await hub.push(); return {"ok": True}


class KitchenIn(BaseModel): text: str; table_number: Optional[int] = None


@app.post("/api/waiter/kitchen")
async def kitchen_msg(b: KitchenIn, s: Session = Depends(db), u: User = Depends(current(("waiter",)))):
    s.add(Call(type="kitchen", table_number=b.table_number, text=b.text[:200])); s.commit(); await hub.push(); return {"ok": True}


# ---------- cashier ----------
class PayIn(BaseModel):
    table_number: Optional[int] = None
    order_id: Optional[int] = None
    method: str
    discount_pct: float = 0


@app.post("/api/cashier/pay")
async def pay(b: PayIn, s: Session = Depends(db), u: User = Depends(current(("cashier",)))):
    if b.method not in ("cash", "card", "qr", "alif"): raise HTTPException(400, "Bad method")
    q = select(Order).where(Order.status != "paid")
    q = q.where(Order.table_number == b.table_number) if b.table_number else q.where(Order.id == b.order_id)
    os_ = s.scalars(q).all()
    if not os_: raise HTTPException(404, "Nothing to pay")
    pct = max(0, min(100, b.discount_pct)); total = 0
    for o in os_:
        o.discount = round(o.total * pct / 100, 2); o.method = b.method; o.status = "paid"; o.paid_at = now(); total += o.total - o.discount
    if b.table_number:
        for c in s.scalars(select(Call).where(Call.table_number == b.table_number, Call.done == False)): c.done = True  # noqa: E712
    s.commit(); await hub.push(); return dict(paid=total)


@app.get("/api/cashier/summary")
def cashier_summary(s: Session = Depends(db), u: User = Depends(current(("cashier",)))):
    start = dt.datetime.combine(now().date(), dt.time.min)
    paid = s.scalars(select(Order).where(Order.status == "paid", Order.paid_at >= start)).all()
    meth = {}
    for o in paid: meth[o.method] = meth.get(o.method, 0) + o.total - o.discount
    return dict(revenue=sum(o.total - o.discount for o in paid), paid=len(paid), discounts=sum(o.discount for o in paid), methods=meth,
                open=s.scalar(select(func.count(func.distinct(func.coalesce(Order.table_number, -Order.id)))).where(Order.status != "paid")))


# ---------- admin ----------
ADM = current(("admin",))


class DishIn(BaseModel):
    category_id: int; name_tg: str = ""; name_ru: str; name_en: str; price: float
    weight: int = 250; minutes: int = 15; available: bool = True; visible: bool = True
    description_tg: str = ""; description_ru: str = ""; description_en: str = ""
    ingredients_tg: str = ""; ingredients_ru: str = ""; ingredients_en: str = ""


@app.post("/api/admin/dishes")
async def dish_add(b: DishIn, s: Session = Depends(db), u: User = Depends(ADM)):
    d = Dish(**b.model_dump()); d.name_tg = d.name_tg or d.name_ru; s.add(d); s.commit(); await hub.push(); return dish_out(d)


@app.put("/api/admin/dishes/{did}")
async def dish_edit(did: int, b: DishIn, s: Session = Depends(db), u: User = Depends(ADM)):
    d = s.get(Dish, did)
    if not d: raise HTTPException(404)
    for k, v in b.model_dump().items(): setattr(d, k, v)
    s.commit(); await hub.push(); return dish_out(d)


@app.patch("/api/admin/dishes/{did}")
async def dish_flags(did: int, b: dict, s: Session = Depends(db), u: User = Depends(ADM)):
    d = s.get(Dish, did)
    if not d: raise HTTPException(404)
    for k in ("available", "visible"):
        if k in b: setattr(d, k, bool(b[k]))
    s.commit(); await hub.push(); return dish_out(d)


@app.delete("/api/admin/dishes/{did}")
async def dish_del(did: int, s: Session = Depends(db), u: User = Depends(ADM)):
    d = s.get(Dish, did)
    if d: s.delete(d); s.commit(); await hub.push()
    return {"ok": True}


@app.post("/api/admin/dishes/{did}/image")
async def dish_image(did: int, file: UploadFile = File(...), s: Session = Depends(db), u: User = Depends(ADM)):
    d = s.get(Dish, did)
    if not d: raise HTTPException(404)
    ext = Path(file.filename or "").suffix.lower()
    if ext not in (".jpg", ".jpeg", ".png", ".webp"): raise HTTPException(400, "Use JPG, PNG or WEBP")
    name = f"{secrets.token_hex(8)}{ext}"
    with open(UPLOADS / name, "wb") as f: shutil.copyfileobj(file.file, f)
    d.image = f"/uploads/{name}"; s.commit(); await hub.push(); return dish_out(d)


@app.delete("/api/admin/dishes/{did}/image")
async def dish_image_del(did: int, s: Session = Depends(db), u: User = Depends(ADM)):
    d = s.get(Dish, did)
    if not d: raise HTTPException(404)
    d.image = None; s.commit(); await hub.push(); return dish_out(d)


class CatIn(BaseModel): name_tg: str = ""; name_ru: str; name_en: str; visible: bool = True


@app.post("/api/admin/categories")
async def cat_add(b: CatIn, s: Session = Depends(db), u: User = Depends(ADM)):
    c = Category(**b.model_dump(), sort=100); c.name_tg = c.name_tg or c.name_ru; s.add(c); s.commit(); await hub.push(); return cat_out(c)


@app.put("/api/admin/categories/{cid}")
async def cat_edit(cid: int, b: CatIn, s: Session = Depends(db), u: User = Depends(ADM)):
    c = s.get(Category, cid)
    if not c: raise HTTPException(404)
    for k, v in b.model_dump().items(): setattr(c, k, v)
    s.commit(); await hub.push(); return cat_out(c)


@app.delete("/api/admin/categories/{cid}")
async def cat_del(cid: int, s: Session = Depends(db), u: User = Depends(ADM)):
    c = s.get(Category, cid)
    if c and s.scalar(select(Dish).where(Dish.category_id == cid)): raise HTTPException(400, "Category has dishes")
    if c: s.delete(c); s.commit(); await hub.push()
    return {"ok": True}


class TableIn(BaseModel): seats: int = 4; zone: str = "hall"


@app.post("/api/admin/tables")
async def table_add(b: TableIn, s: Session = Depends(db), u: User = Depends(ADM)):
    n = (s.scalar(select(func.max(RTable.number))) or 0) + 1
    t = RTable(number=n, seats=b.seats, zone=b.zone); s.add(t); s.commit(); await hub.push(); return dict(number=n, seats=t.seats, zone=t.zone)


@app.put("/api/admin/tables/{num}")
async def table_edit(num: int, b: TableIn, s: Session = Depends(db), u: User = Depends(ADM)):
    t = s.scalar(select(RTable).where(RTable.number == num))
    if not t: raise HTTPException(404)
    t.seats, t.zone = b.seats, b.zone; s.commit(); await hub.push(); return {"ok": True}


@app.get("/api/admin/tables")
def admin_tables(s: Session = Depends(db), u: User = Depends(ADM)): return public_tables(s)


class UserIn(BaseModel): username: str; password: str; role: str; name: str = ""


@app.get("/api/admin/users")
def users(s: Session = Depends(db), u: User = Depends(ADM)):
    return [dict(id=x.id, username=x.username, role=x.role, name=x.name, active=x.active) for x in s.scalars(select(User))]


@app.post("/api/admin/users")
def user_add(b: UserIn, s: Session = Depends(db), u: User = Depends(ADM)):
    if b.role not in ("admin", "cashier", "chef", "waiter") or len(b.password) < 6: raise HTTPException(400, "Bad role or short password (min 6)")
    if s.scalar(select(User).where(User.username == b.username.lower())): raise HTTPException(400, "Login already exists")
    s.add(User(username=b.username.strip().lower(), password_hash=hash_pw(b.password), role=b.role, name=b.name)); s.commit(); return {"ok": True}


@app.patch("/api/admin/users/{uid}")
def user_edit(uid: int, b: dict, s: Session = Depends(db), u: User = Depends(ADM)):
    x = s.get(User, uid)
    if not x: raise HTTPException(404)
    if "password" in b and len(b["password"]) >= 6: x.password_hash = hash_pw(b["password"])
    if "active" in b and x.id != u.id: x.active = bool(b["active"])
    s.commit(); return {"ok": True}


@app.get("/api/admin/stats")
def stats(range: str = "today", s: Session = Depends(db), u: User = Depends(ADM)):
    today = now().date()
    days = {"today": 1, "week": 7, "month": 30}[range]
    start = dt.datetime.combine(today - dt.timedelta(days=days - 1), dt.time.min)
    paid = s.scalars(select(Order).where(Order.status == "paid", Order.paid_at >= start)).all()
    if range == "today":
        buckets = {h: 0.0 for h in range_(10, 23)}
        for o in paid: buckets[min(22, max(10, o.paid_at.hour))] += o.total - o.discount
        series = [dict(label=f"{h}:00", value=v) for h, v in buckets.items()]
    else:
        buckets = {today - dt.timedelta(days=i): 0.0 for i in reversed(range_(days))}
        for o in paid: buckets[o.paid_at.date()] += o.total - o.discount
        series = [dict(label=d.strftime("%d.%m"), value=v) for d, v in buckets.items()]
    top: dict = {}
    for o in paid:
        for i in o.items:
            e = top.setdefault(i.dish_id, dict(dish_id=i.dish_id, n=[i.name_tg, i.name_ru, i.name_en], qty=0)); e["qty"] += i.qty
    chan = {"dine": 0, "take": 0, "delivery": 0}
    for o in paid: chan[o.type] += 1
    meth: dict = {}
    for o in paid: meth[o.method] = meth.get(o.method, 0) + 1
    live = s.scalars(select(Order).where(Order.status != "paid")).all()
    busy = {o.table_number for o in live if o.table_number}
    return dict(revenue=sum(x["value"] for x in series), series=series, top=sorted(top.values(), key=lambda e: -e["qty"])[:6], channels=chan, methods=meth,
                active_orders=len(live), active_tables=len(busy), tables=s.scalar(select(func.count(RTable.id))),
                waiters=s.scalar(select(func.count(User.id)).where(User.role == "waiter", User.active == True)))  # noqa: E712


range_ = range  # `range` is shadowed by the query parameter above


# ---------- seed ----------
def seed():
    with SessionLocal() as s:
        if s.scalar(select(func.count(User.id))): return
        for un, pw, role, name in [("admin", "admin123", "admin", "Сарвар"), ("cashier", "cashier123", "cashier", "Мадина"), ("chef", "chef123", "chef", "Ошпаз"), ("waiter", "waiter123", "waiter", "Зарина")]:
            s.add(User(username=un, password_hash=hash_pw(pw), role=role, name=name))
        cats = [("Миллӣ", "Национальная", "National"), ("Гриль", "Гриль", "Grills"), ("Нӯшокиҳо", "Напитки", "Drinks"), ("Десертҳо", "Десерты", "Desserts")]
        cs = []
        for i, (a, b_, c) in enumerate(cats):
            x = Category(name_tg=a, name_ru=b_, name_en=c, sort=i); s.add(x); cs.append(x)
        s.flush()
        D = [  # cat, tg, ru, en, price, weight, min, art
            (0, "Палав", "Плов", "Plov (Osh)", 45, 350, 15, "plate|#E9A93B|#C2410C|#FDE68A"), (0, "Қурутоб", "Курутоб", "Qurutob", 40, 380, 12, "plate|#F3EBDD|#DC2626|#86EFAC"),
            (0, "Самбуса", "Самса", "Sambusa", 12, 110, 18, "pastry|#E5A04B|#B45309|#FEF3C7"), (0, "Манту", "Манты", "Manti", 38, 300, 20, "plate|#F4E4C1|#A16207|#FFFBEB"),
            (0, "Лағмон", "Лагман", "Lagman", 35, 400, 14, "bowl|#C2410C|#65A30D|#FDBA74"), (0, "Шӯрбо", "Шурпа", "Shurbo soup", 42, 420, 16, "bowl|#D9A441|#16A34A|#FEF08A"),
            (1, "Кабоби гӯсфанд", "Кебаб из баранины", "Lamb kebab", 55, 220, 20, "skewer|#9A4A1F|#451A03|#DC2626"), (1, "Шашлики мурғ", "Шашлык куриный", "Chicken shashlik", 38, 200, 18, "skewer|#D69E5B|#92400E|#16A34A"),
            (1, "Люля-кабоб", "Люля-кебаб", "Lyulya kebab", 35, 180, 15, "skewer|#B45309|#431407|#F59E0B"), (1, "Гулмоҳии бирён", "Форель на гриле", "Grilled trout", 70, 320, 25, "plate|#E3A878|#7C2D12|#FEF9C3"),
            (2, "Чойи сабз", "Зелёный чай", "Green tea", 8, 400, 3, "cup|#B7D17A|#65A30D|#fff"), (2, "Лимонад", "Домашний лимонад", "Homemade lemonade", 18, 400, 4, "glass|#FDE047|#16A34A|#FACC15"),
            (2, "Компот", "Компот", "Berry compote", 12, 400, 2, "glass|#BE185D|#A21CAF|#F9A8D4"), (2, "Нӯшокии газдор", "Газировка", "Soft drink", 10, 330, 1, "glass|#78350F|#DC2626|#FDE68A"),
            (3, "Пахлава", "Пахлава", "Baklava", 22, 120, 5, "cake|#E0A93B|#B45309|#F5D58A"), (3, "Чак-чак", "Чак-чак", "Chak-chak", 18, 150, 5, "balls|#F2B84B|#D97706|#FDE68A"),
            (3, "Яхмос", "Мороженое", "Ice cream", 15, 120, 2, "scoops|#FBCFE8|#92400E|#FDE68A"), (3, "Наполеон", "Наполеон", "Napoleon cake", 25, 140, 5, "cake|#FEF3C7|#F59E0B|#FDE68A"),
        ]
        ds = []
        for c, a, b_, e, p, w, m, art in D:
            d = Dish(category_id=cs[c].id, name_tg=a, name_ru=b_, name_en=e, price=p, weight=w, minutes=m, art=art); s.add(d); ds.append(d)
        for n, (seats, zone) in enumerate([(2, "hall"), (4, "hall"), (4, "hall"), (4, "hall"), (6, "hall"), (2, "hall"), (4, "hall"), (4, "hall"), (6, "terrace"), (2, "terrace"), (4, "terrace"), (8, "vip"), (4, "vip"), (6, "vip")], 1):
            s.add(RTable(number=n, seats=seats, zone=zone))
        s.flush()
        rnd = random.Random(7)  # demo history so the analytics charts are not empty
        for _ in range(420):
            when = now() - dt.timedelta(days=rnd.randint(0, 29), hours=rnd.randint(0, 11), minutes=rnd.randint(0, 59))
            when = when.replace(hour=rnd.choice([11, 12, 13, 14, 15, 18, 19, 20, 21]))
            o = Order(table_number=rnd.randint(1, 14) if rnd.random() < .75 else None, type="dine", status="paid", created_at=when, paid_at=when + dt.timedelta(minutes=50), method=rnd.choices(["cash", "card", "qr", "alif"], [52, 24, 15, 9])[0])
            if o.table_number is None: o.type = rnd.choice(["take", "delivery"])
            for d in rnd.sample(ds, rnd.randint(1, 4)):
                o.items.append(OrderItem(dish_id=d.id, name_tg=d.name_tg, name_ru=d.name_ru, name_en=d.name_en, price=d.price, qty=rnd.randint(1, 3)))
            s.add(o)
        s.commit()


seed()

# ---------- serve the built React app (npm run build in ../frontend) ----------
from fastapi.responses import FileResponse  # noqa: E402
DIST = BASE.parent / "frontend" / "dist"
if DIST.exists():
    app.mount("/assets", StaticFiles(directory=DIST / "assets"), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    def spa(path: str):
        f = DIST / path
        return FileResponse(f if path and f.is_file() else DIST / "index.html")
