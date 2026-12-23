"""The invented data behind the business demo (see demo_server.py).

Every company, strain, patient and figure here is made up. Businesses are shown
this, so never add a real company or product name, and use only phone numbers
Ofcom sets aside for drama (01632 960xxx).

Not to be confused with demo_data.py, which hides the older made-up batches in
the live database.
"""

import json
import random
import secrets
from datetime import date, datetime, timedelta, timezone

from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import hash_password
from app.config import settings
from app.database import async_session
from app.models import (
    Batch,
    BatchTerpene,
    Clinic,
    CompanyConfirmation,
    ConditionRating,
    GearListing,
    GearReview,
    Grower,
    LibraryListType,
    Pharmacy,
    Review,
    ReviewStatus,
    Strain,
    Terpene,
    User,
    UserFollow,
    UserLibraryEntry,
)
from app.services.gear import RATING_KEYS
from app.services.ranks import maybe_promote

# name, country, city, irradiates, confirmed by the company
GROWERS = [
    ("Thistlebeck Growers", "United Kingdom", "Thistlebeck", False, True),
    ("Harrowmere Farms", "United Kingdom", "Harrowmere", False, True),
    ("Verdelune Cultivo", "Portugal", "Vila Verdelune", True, True),
    ("Skarvik Botanics", "Denmark", "Skarvik", True, True),
    ("Ostrelle Pharma", "Canada", "Ostrelle", True, False),
]

PHARMACIES = [
    ("Quillbrook Pharmacy", "Quillbrook", "Dispensing pharmacy with next-day tracked delivery across the UK.", True),
    ("Pennywick Dispensary", "Pennywick", "Specialist pharmacy that works with several prescribing clinics.", True),
    ("Tarnside Specials", "Tarnside", "Specials pharmacy with a patient helpline six days a week.", False),
]

# name, location, description, specialties, fee, appointments, confirmed
CLINICS = [
    ("Larkhollow Clinic", "Larkhollow", "Consultant-led clinic for new and transferring patients.",
     ["Chronic pain", "Anxiety", "Sleep disorders"], 60, "Video first appointment, in-person follow-ups available.", True),
    ("Wrenfield Clinic", "Online UK-wide", "Monthly plan that covers appointments and repeat prescriptions.",
     ["Anxiety", "PTSD", "ADHD"], 20, "Video only.", True),
    ("Fernmoor Clinic", "Fernmoor", "Small team with a focus on long-term pain.",
     ["Chronic pain", "Fibromyalgia", "Neurological"], 95, "In-person or video.", True),
    ("Oxlade Finch Clinic", "Oxlade", "Private clinic with evening and weekend appointments.",
     ["Chronic pain", "Migraine"], 80, "Video appointments UK-wide.", False),
]

TERPENES = [
    ("Myrcene", "Earthy, musky, herbal", "herbal, clove"),
    ("Limonene", "Citrus, fresh", "lemon, orange"),
    ("Caryophyllene", "Spicy, peppery, woody", "pepper, clove"),
    ("Linalool", "Floral, lavender", "lavender"),
    ("Pinene", "Pine, sharp, fresh", "pine, rosemary"),
    ("Humulene", "Earthy, woody, hoppy", "hops"),
    ("Terpinolene", "Herbal, floral, piney", "nutmeg, lilac"),
    ("Ocimene", "Sweet, herbal, woody", "mint, parsley"),
]

_NIGHT = (["Relaxed", "Sleepy", "Couch-Locked", "Hungry", "Happy"], ["Insomnia", "Chronic Pain", "Muscle Spasms", "PTSD"])
_DAY = (["Energetic", "Focused", "Creative", "Happy", "Chatty"], ["ADHD", "Depression", "Migraines", "Nausea"])
_MIXED = (["Relaxed", "Happy", "Euphoric", "Giggly", "Creative"], ["Anxiety", "Chronic Pain", "Arthritis", "Depression"])

# name, type, grower, genetics, THC, CBD, terpenes (strongest first), flavours,
# effects and conditions, then how well each batch was received, oldest first
STRAINS = [
    ("Copper Lantern", "indica", 0, "Lantern Kush x Copper Hill", 22.4, 0.6, ["Myrcene", "Caryophyllene", "Humulene"], ["Earthy", "Spicy", "Woody"], _NIGHT, (3.4, 3.9, 4.6)),
    ("Harbour Fog", "sativa", 0, "Fogbank Haze x Harbour Light", 19.8, 0.3, ["Terpinolene", "Limonene", "Pinene"], ["Citrus", "Pine", "Herbal"], _DAY, (4.3, 4.4)),
    ("Bramble Static", "hybrid", 0, "Bramble No. 4 x Static", 21.1, 0.5, ["Caryophyllene", "Limonene", "Linalool"], ["Berry", "Sweet", "Gassy"], _MIXED, (4.5, 4.4)),
    ("Midnight Orchard", "indica", 1, "Orchard Kush x Night Plum", 24.2, 0.4, ["Myrcene", "Linalool", "Caryophyllene"], ["Grape", "Sweet", "Floral"], _NIGHT, (4.6, 3.9, 3.3)),
    ("Paper Kite", "sativa", 1, "Kite Haze x Lemon Paper", 18.3, 0.8, ["Limonene", "Terpinolene", "Ocimene"], ["Lemon", "Sweet", "Mint"], _DAY, (4.1, 4.2)),
    ("Quarry Gold", "hybrid", 1, "Goldstone x Quarry Cheese", 20.6, 0.7, ["Caryophyllene", "Humulene", "Myrcene"], ["Cheese", "Earthy", "Peppery"], _MIXED, (3.7,)),
    ("Velvet Tram", "indica", 2, "Velvet OG x Tramline", 23.0, 0.5, ["Myrcene", "Caryophyllene", "Limonene"], ["Vanilla", "Earthy", "Gassy"], _NIGHT, (4.2, 4.3)),
    ("Solstice Fizz", "sativa", 2, "Solstice Haze x Citrus Fizz", 20.2, 0.2, ["Limonene", "Pinene", "Terpinolene"], ["Citrus", "Tropical", "Sweet"], _DAY, (3.6, 4.5)),
    ("Moth Garden", "hybrid", 2, "Moonmoth x Garden Glue", 25.1, 0.3, ["Caryophyllene", "Limonene", "Myrcene"], ["Diesel", "Floral", "Spicy"], _MIXED, (4.7,)),
    ("North Pier", "indica", 3, "Pier Kush x Northern Slate", 21.7, 0.9, ["Myrcene", "Pinene", "Humulene"], ["Pine", "Woody", "Earthy"], _NIGHT, (3.9, 3.8)),
    ("Clockwork Mint", "hybrid", 3, "Mint Works x Cog Cookies", 19.4, 1.1, ["Limonene", "Caryophyllene", "Linalool"], ["Mint", "Vanilla", "Sweet"], _MIXED, (4.4, 4.5)),
    ("Balance No. 9", "hybrid", 3, "High-CBD selection", 9.2, 10.4, ["Myrcene", "Pinene", "Linalool"], ["Herbal", "Honey", "Floral"], (["Relaxed", "Focused", "Happy"], ["Anxiety", "Inflammation", "Arthritis"]), (4.3, 4.2)),
    ("Tin Roof Rain", "sativa", 4, "Rainmaker x Tin Haze", 17.9, 0.4, ["Terpinolene", "Ocimene", "Myrcene"], ["Herbal", "Woody", "Citrus"], _DAY, (3.2, 3.0)),
    ("Saltmarsh Kush", "indica", 4, "Saltmarsh landrace selection", 22.9, 0.5, ["Myrcene", "Humulene", "Caryophyllene"], ["Skunky", "Earthy", "Peppery"], _NIGHT, (3.8, 3.7)),
]

PATIENTS = [
    "maple_and_mist", "kettle_on", "quiet_rower", "dovetail_dan", "pebble87", "nightowl_nia",
    "tea_then_sleep", "slowmornings", "gardengate", "ferrous_fox", "ritaruns", "blue_biro",
    "oakley_dokes", "windowseat", "marmalade_m", "hillwalker_h", "patchwork_p", "lofi_lou",
]
_AVATARS = ["Astra", "Bramble", "Citrus", "Dune", "Ember", "Fox", "Glacier", "Halo", "Iris",
            "Jet", "Koa", "Lumen", "Marigold", "Nimbus", "Onyx", "Pip", "Quill", "Rune"]

EQUIPMENT = [
    ("Emberline 2", "dry-herb-vaporiser", "Emberline", 4.5),
    ("Pocket Kestrel", "dry-herb-vaporiser", "Kestrelworks", 3.8),
    ("Millstone Four-Piece", "grinder", "Millstone & Co", 4.3),
    ("Keepwell Jar", "storage", "Keepwell", 4.6),
]
SUPPLIERS = [
    ("Vapewright", "online-shop", 4.4),
    ("The Grinder Shed", "online-shop", 3.6),
    ("Keepwell Direct", "manufacturer", 4.7),
]


def _now() -> datetime:
    # Naive UTC, matching the DateTime columns elsewhere in the schema.
    return datetime.now(timezone.utc).replace(tzinfo=None)


def _score(rng: random.Random, centre: float) -> int:
    return max(1, min(5, round(rng.gauss(centre, 0.6))))


def _narrative(rng: random.Random, name: str, flavours: list[str], effects: list[str], quality: float) -> str:
    f1, f2 = (f.lower() for f in rng.sample(flavours, 2))
    e1, e2 = (e.lower() for e in rng.sample(effects, 2))
    opening = rng.choice([
        f"Strong {f1} smell as soon as I opened the tub, with a bit of {f2} behind it.",
        f"{name} tastes more {f1} than I expected, then {f2} at the end.",
        f"Clear {f1} and {f2} notes, and they last to the end of the session.",
    ])
    effect = rng.choice([
        f"Left me {e1} and {e2} for a couple of hours.",
        f"Mostly {e1} for me, a little {e2} later on.",
        f"I felt {e1} within ten minutes. It wore off gently.",
    ])
    if quality >= 4.2:
        close = ["Well cured and evenly trimmed. I'd ask for this batch again.",
                 "Moisture was spot on. The best batch of this I've had.",
                 "Good sized buds and hardly any stem."]
    elif quality >= 3.6:
        close = ["A little dry, but nothing a humidity pack didn't fix.",
                 "Solid, though the buds were on the small side.",
                 "Fair batch. My last one smelled stronger."]
    else:
        close = ["Arrived dry and crumbly, which let it down.",
                 "Quite a lot of stem and small buds in this one.",
                 "Not as good as the earlier batch I had."]
    return f"{opening} {effect} {rng.choice(close)}"


async def seed_demo() -> None:
    """Fill the demo's empty database. Same data every time, dated up to today."""
    if not (settings.DEMO_MODE and settings.is_sqlite):
        raise RuntimeError("Demo data only goes in the demo's own database")
    rng = random.Random(9)
    now, today = _now(), date.today()

    async with async_session() as db:
        growers = [
            Grower(name=n, country_of_origin=c, phone_number=f"01632 960{100 + i}",
                   address_city=city, address_country=c)
            for i, (n, c, city, _, _) in enumerate(GROWERS)
        ]
        pharmacies = [Pharmacy(name=n, location=loc, description=d) for n, loc, d, _ in PHARMACIES]
        clinics = [
            Clinic(name=n, location=loc, description=d, specialties=json.dumps(s),
                   consultation_fee_gbp=fee, consultation_style=style)
            for n, loc, d, s, fee, style, _ in CLINICS
        ]
        terpenes = {n: Terpene(name=n, description=d, aroma_notes=a) for n, d, a in TERPENES}
        # Nobody signs in to these accounts with a password.
        no_login = hash_password(secrets.token_urlsafe(32))
        patients = [
            User(username=name, email=f"{name}@example.com", password_hash=no_login, is_verified=True,
                 avatar_url=f"https://api.dicebear.com/9.x/avataaars/svg?seed={seed}&radius=50",
                 kudos_points=rng.choice([40, 120, 180, 340, 520, 800, 1900]))
            for name, seed in zip(PATIENTS, _AVATARS, strict=True)
        ]
        for p in patients:
            maybe_promote(p)
        db.add_all([*growers, *pharmacies, *clinics, *terpenes.values(), *patients])
        await db.flush()

        for kind, companies, rows in (
            ("grower", growers, GROWERS), ("pharmacy", pharmacies, PHARMACIES), ("clinic", clinics, CLINICS),
        ):
            for company, row in zip(companies, rows, strict=True):
                if row[-1]:
                    db.add(CompanyConfirmation(kind=kind, company_id=company.id, confirmed_by="demo"))

        for i, (name, kind, g, genetics, thc, cbd, terps, flavours, (effects, conditions), batches) in enumerate(STRAINS):
            strain = Strain(
                name=name, strain_type=kind, genetics=genetics, grower_id=growers[g].id, approved=True,
                description=f"An invented strain for this demo, with {flavours[0].lower()} and "
                f"{flavours[1].lower()} flavours.",
                created_at=now - timedelta(days=200 - i),
            )
            db.add(strain)
            await db.flush()
            for n, quality in enumerate(batches):
                age = 25 + 50 * (len(batches) - 1 - n) + rng.randint(0, 12)
                batch = Batch(
                    strain_id=strain.id, grower_id=strain.grower_id, batch_number=f"DEMO-{i + 1:02d}{'ABC'[n]}",
                    thc_percentage=round(thc + rng.uniform(-1.2, 1.2), 1),
                    cbd_percentage=round(cbd + rng.uniform(-0.1, 0.1), 1),
                    tested_date=today - timedelta(days=age + 14), irradiated=GROWERS[g][3],
                    dispensing_pharmacy_id=pharmacies[(i + n) % len(pharmacies)].id, approved=True,
                    created_at=now - timedelta(days=age),
                )
                batch.terpene_profiles = [
                    BatchTerpene(terpene_id=terpenes[t].id, percentage=round(top + rng.uniform(-0.12, 0.12), 2))
                    for t, top in zip(terps, (1.3, 0.7, 0.35), strict=True)
                ]
                db.add(batch)
                await db.flush()
                # Always enough for the condition totals, which need five.
                for patient in rng.sample(patients, rng.randint(5, 9)):
                    patient.review_count += 1
                    helped = _score(rng, quality)
                    review = Review(
                        user_id=patient.id, batch_id=batch.id,
                        appearance_rating=_score(rng, quality), aroma_rating=_score(rng, quality),
                        moisture_rating=_score(rng, quality - 0.1), flavour_rating=_score(rng, quality),
                        effect_rating=_score(rng, quality + 0.1),
                        written_narrative=_narrative(rng, name, flavours, effects, quality),
                        photo_verified=True, confirmed_own_experience=True, confirmed_medical_only=True,
                        consumption_method="vape",
                        effects=json.dumps(rng.sample(effects, 3)), flavours=json.dumps(rng.sample(flavours, 2)),
                        condition_efficacy_rating=helped,
                        effect_duration_hours=rng.randint(1, 4), effect_duration_mins=rng.choice([0, 15, 30, 45]),
                        status=ReviewStatus.APPROVED.value, helpful_votes=rng.randint(0, 24),
                        created_at=now - timedelta(days=rng.uniform(0.2, age - 1)),
                    )
                    review.condition_ratings = [
                        ConditionRating(condition_name=rng.choice(conditions), efficacy_rating=helped)
                    ]
                    db.add(review)

        listings = [("equipment", n, c, maker, q) for n, c, maker, q in EQUIPMENT]
        listings += [("supplier", n, c, None, q) for n, c, q in SUPPLIERS]
        for kind, name, category, maker, quality in listings:
            listing = GearListing(kind=kind, name=name, category=category, maker=maker, approved=True)
            db.add(listing)
            await db.flush()
            for patient in rng.sample(patients, rng.randint(3, 6)):
                overall = _score(rng, quality)
                if kind == "equipment":
                    text = {5: "Does exactly what I need and feels built to last.",
                            4: "Good all round. Cleaning takes a little practice."}.get(
                        overall, "Works, but I expected better for the price.")
                else:
                    text = {5: "Arrived next day, well packed, and they answered my question quickly.",
                            4: "Smooth order and fair prices. Delivery took two days."}.get(
                        overall, "Order was right in the end, but it was late and hard to chase.")
                db.add(GearReview(
                    user_id=patient.id, listing_id=listing.id, overall_rating=overall,
                    ratings=json.dumps({k: _score(rng, quality) for k in RATING_KEYS[kind]}),
                    written_narrative=text, status=ReviewStatus.APPROVED.value,
                    created_at=now - timedelta(days=rng.uniform(1, 60)),
                ))
        await db.commit()


async def add_visitor(db: AsyncSession, username: str) -> User:
    """A ready-made patient account, so the dashboard and library aren't empty."""
    visitor = User(
        username=username, email=f"{username}@example.com", is_verified=True,
        password_hash="!",  # signed in by the demo link only
        bio="This is a demo account. Change anything you like.",
        avatar_url="https://api.dicebear.com/9.x/avataaars/svg?seed=Willow&radius=50",
        kudos_points=140, following_count=3,
    )
    maybe_promote(visitor)
    db.add(visitor)
    await db.flush()
    # Rows are always added in the same order, so these ids are known.
    db.add_all([UserFollow(follower_id=visitor.id, following_id=i) for i in (1, 2, 3)])
    for list_type, batch_id in (
        (LibraryListType.FAVOURITE, 3), (LibraryListType.TRIED, 5), (LibraryListType.WISHLIST, 9),
    ):
        batch = await db.get(Batch, batch_id)
        db.add(UserLibraryEntry(
            user_id=visitor.id, batch_id=batch.id, strain_id=batch.strain_id, list_type=list_type.value,
        ))
    await db.flush()
    await db.refresh(visitor)
    return visitor
