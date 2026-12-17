"""
Seed script — populates the local SQLite database with dummy growers,
strains, batches, users, and reviews so the frontend has data to render.

Usage:
    cd backend
    python seed.py
"""

import asyncio
import json
import random
from datetime import date, datetime, timedelta

from sqlalchemy import select, text

from app.config import settings
from app.database import Base, async_session, engine
from app.models import (
    Batch,
    BatchTerpene,
    Clinic,
    ConditionRating,
    Grower,
    Pharmacy,
    Review,
    ReviewStatus,
    Strain,
    StrainType,
    Terpene,
    User,
)

# ── Grower data (real UK medical cannabis producers / importers) ──────────────

GROWERS = [
    {"name": "GW Pharmaceuticals", "country_of_origin": "United Kingdom", "verified": True,
     "phone_number": "+44 1980 557 100",
     "address_street": "Sovereign House, Vision Park", "address_city": "Cambridge",
     "address_postcode": "CB24 9BZ", "address_country": "United Kingdom"},
    {"name": "Northern Leaf", "country_of_origin": "United Kingdom", "verified": True,
     "phone_number": "+44 1534 280 280",
     "address_street": "Le Hocq Lane", "address_city": "St Clement, Jersey",
     "address_postcode": "JE2 6FN", "address_country": "United Kingdom"},
    {"name": "Dalgety", "country_of_origin": "United Kingdom", "verified": True,
     "phone_number": "+44 1424 575 575",
     "address_city": "Sussex", "address_country": "United Kingdom"},
    {"name": "Glass Pharms", "country_of_origin": "United Kingdom", "verified": True,
     "phone_number": "+44 20 8617 9999",
     "address_city": "Bedford", "address_country": "United Kingdom"},
    {"name": "PLF Pharma", "country_of_origin": "Germany", "verified": True,
     "address_city": "Frankfurt", "address_country": "Germany"},
    {"name": "Tilray", "country_of_origin": "Canada", "verified": True,
     "phone_number": "+1 855 295 8254",
     "address_street": "655 Madison Avenue, 19th Floor", "address_city": "New York",
     "address_postcode": "NY 10065", "address_country": "United States"},
    {"name": "Aurora", "country_of_origin": "Canada", "verified": True,
     "address_city": "Edmonton, Alberta", "address_country": "Canada"},
    {"name": "Bedrocan", "country_of_origin": "Netherlands", "verified": True,
     "phone_number": "+31 599 363 800",
     "address_street": "Cannabislaan 1", "address_city": "Veendam",
     "address_postcode": "9641 KW", "address_country": "Netherlands"},
    {"name": "Noidecs", "country_of_origin": "Portugal", "verified": True,
     "address_city": "Lisbon", "address_country": "Portugal"},
    {"name": "Khiron", "country_of_origin": "Colombia", "verified": True,
     "address_city": "Bogotá", "address_country": "Colombia"},
    {"name": "Grow Pharma", "country_of_origin": "United Kingdom", "verified": True,
     "phone_number": "+44 20 3941 6111",
     "address_city": "London", "address_country": "United Kingdom"},
    {"name": "BOL Pharma", "country_of_origin": "Israel", "verified": True,
     "address_city": "Revadim", "address_country": "Israel"},
    {"name": "Cellen", "country_of_origin": "United Kingdom", "verified": True,
     "address_city": "London", "address_country": "United Kingdom"},
    {"name": "Cantourage", "country_of_origin": "Germany", "verified": True,
     "phone_number": "+49 30 5800 8800",
     "address_street": "Pohlstraße 20", "address_city": "Berlin",
     "address_postcode": "10785", "address_country": "Germany"},
    {"name": "Lyphe Group", "country_of_origin": "United Kingdom", "verified": True,
     "phone_number": "+44 20 7193 1864",
     "address_city": "London", "address_country": "United Kingdom"},
    {"name": "Althea", "country_of_origin": "Australia", "verified": True,
     "address_city": "Melbourne, VIC", "address_country": "Australia"},
    {"name": "MedCan", "country_of_origin": "Australia", "verified": True,
     "address_city": "Sydney, NSW", "address_country": "Australia"},
    {"name": "Fotmer", "country_of_origin": "Uruguay", "verified": True,
     "address_city": "Nueva Helvecia", "address_country": "Uruguay"},
]

# ── Strain data ───────────────────────────────────────────────────────────────

# (name, type, grower_idx, aliases, genetics)
STRAINS = [
    ("Adven EMT-1 Flos", StrainType.INDICA, 0, "EMT-1, Egyptian", None),
    ("Adven EMT-2 Flos", StrainType.SATIVA, 0, "EMT-2", None),
    ("Gorilla Glue", StrainType.HYBRID, 1, "GG4, Original Glue", "Chem's Sister x Sour Dubb x Chocolate Diesel"),
    ("Gelato", StrainType.HYBRID, 1, "Larry Bird, Zelato", "Sunset Sherbet x Thin Mints GSC"),
    ("Isando", StrainType.INDICA, 2, "Royal Moby", "Haze x White Widow"),
    ("Mahdjong", StrainType.SATIVA, 2, None, None),
    ("Strawberry Glue", StrainType.HYBRID, 3, "Strawberry Gorilla", "Strawberry Diesel x Gorilla Glue"),
    ("Hindu Kush", StrainType.INDICA, 3, "HK, Pure Kush", "Landrace (Hindu Kush Mountains)"),
    ("Ghost Train Haze", StrainType.SATIVA, 4, "GTH, Ghost OG", "Ghost OG x Neville's Wreck"),
    ("Gelato Runtz", StrainType.HYBRID, 4, "Larry Bird, Zelato", "Gelato x Zkittlez x Runtz"),
    ("Master Kush", StrainType.INDICA, 5, "High Rise, Grandmaster", "Hindu Kush x Skunk #1"),
    ("Purple Kush", StrainType.INDICA, 5, "Purple Hindu, PK", "Hindu Kush x Purple Afghani"),
    ("Pedanios 22/1", StrainType.SATIVA, 6, None, None),
    ("Pedanios 20/1", StrainType.HYBRID, 6, None, None),
    ("Bedica", StrainType.INDICA, 7, "Talea", None),
    ("Bedrobinol", StrainType.SATIVA, 7, "Jack Herer", "Haze x Northern Lights #5 x Shiva Skunk"),
    ("Shishkaberry", StrainType.INDICA, 8, "Kish, DJ Short", "DJ Short Blueberry x Afghani"),
    ("Amnesia Haze", StrainType.SATIVA, 8, "Amnesia, Ammo", "South Asian x Jamaican x Afghani Hawaiian"),
    ("Afghan Kush", StrainType.INDICA, 9, "Afghan, Afghani", "Landrace (Afghanistan)"),
    ("Herijuana", StrainType.INDICA, 10, "Heri, Woodhorse", "Petrolia Headstash x Killer New Haven"),
    ("Blue Cheese", StrainType.INDICA, 11, "Blueberry Cheese, BC", "Blueberry x UK Cheese"),
    ("Lemon Skunk", StrainType.SATIVA, 12, "Lemon S, DNA Lemon", "Skunk #1 pheno x Skunk #1 pheno"),
    ("Warlock", StrainType.HYBRID, 13, "Magus Genetics", "Skunk #1 x Afghani"),
    ("Super Lemon Haze", StrainType.SATIVA, 14, "SLH, Lemon Haze", "Lemon Skunk x Super Silver Haze"),
    ("Henik", StrainType.HYBRID, 15, None, None),
    ("Pink Kush", StrainType.INDICA, 16, "Pink OG, PK", "OG Kush phenotype"),
    ("Uruguayan Kush", StrainType.INDICA, 17, "UKush", None),
]

# ── Pharmacies (real UK dispensing pharmacies for medical cannabis) ──────────

PHARMACIES = [
    {"name": "IPS Pharma", "location": "Wickford, Essex", "website": "https://ipspecialspharma.com", "description": "Specials manufacturer and dispensing pharmacy supplying unlicensed medical cannabis to UK clinics.", "verified": True},
    {"name": "Dispensary Green", "location": "Crawley, West Sussex", "website": "https://dispensarygreen.com", "description": "UK specialist pharmacy focused on medical cannabis dispensing with mail-order across England, Scotland and Wales.", "verified": True},
    {"name": "Lyphe Pharmacy", "location": "London", "website": "https://lyphegroup.com", "description": "Dispensing arm of the Lyphe Group, fulfilling prescriptions written through Lyphe Clinic and partner clinics.", "verified": True},
    {"name": "Curaleaf Pharmacy", "location": "Stoke-on-Trent", "website": "https://curaleafclinic.com", "description": "Vertically-integrated pharmacy paired with Curaleaf Clinic; UK distribution of Curaleaf-imported product.", "verified": True},
    {"name": "Mamedica Pharmacy", "location": "London", "website": "https://mamedica.co.uk", "description": "Mamedica's dispensing pharmacy — exclusive fulfilment for Mamedica subscription patients.", "verified": True},
    {"name": "Astral Health", "location": "Knaresborough, North Yorkshire", "website": "https://astralhealth.co.uk", "description": "Independent specials pharmacy offering same-day dispensing for Northern England clinics.", "verified": True},
    {"name": "Releaf Pharmacy", "location": "Cambridge", "website": "https://releaf.co.uk", "description": "In-house dispensing for Releaf clinic patients on the all-in monthly subscription model.", "verified": True},
    {"name": "Cellen Vivary", "location": "London", "website": "https://cellen.life", "description": "Cellen Therapeutics' dispensing pharmacy — partnered with Lyphe Clinic and other major prescribers.", "verified": True},
    {"name": "Marvera Specials", "location": "Bedford", "website": "https://marvera.co.uk", "description": "Independent specials pharmacy dispensing imported medical cannabis flower and oils to UK clinics.", "verified": True},
    {"name": "Roseway Labs", "location": "London", "website": "https://rosewaylabs.com", "description": "Specials pharmacy and product developer working with multiple UK prescribing clinics.", "verified": True},
    {"name": "Pharmadica", "location": "London", "website": "https://pharmadica.uk", "description": "Specials pharmacy with same-day delivery into central London and next-day nationwide.", "verified": False},
    {"name": "Lloydspharmacy Specials", "location": "Coventry", "website": "https://lloydspharmacy.com", "description": "High-street pharmacy chain offering specials dispensing including medical cannabis via select clinics.", "verified": False},
]

# ── Clinics (real UK prescribing clinics for medical cannabis) ───────────────

CLINICS = [
    {"name": "Sapphire Medical Clinics", "location": "London (Harley Street)", "website": "https://sapphireclinics.com", "description": "MHRA-registered specialist clinic with the UK Medical Cannabis Registry; consultants across pain, mental health and neurology.", "specialties": '["Chronic pain", "Anxiety", "PTSD", "Sleep disorders", "Neurological"]', "consultation_fee_gbp": 150, "consultation_style": "Video first appointment, in-person follow-ups available at the London clinic.", "cqc_report_url": "https://www.cqc.org.uk/location/1-10148716421", "verified": True},
    {"name": "Lyphe Clinic", "location": "London", "website": "https://lyphe.com", "description": "Formerly The Medical Cannabis Clinics. One of the longest-running prescribers in the UK with a large multi-disciplinary consultant team.", "specialties": '["Chronic pain", "Anxiety", "ADHD", "Cancer-related symptoms", "Palliative care"]', "consultation_fee_gbp": 100, "consultation_style": "Video consultations UK-wide; in-person available in London.", "cqc_report_url": "https://www.cqc.org.uk/location/1-9421283099", "verified": True},
    {"name": "Mamedica", "location": "London", "website": "https://mamedica.co.uk", "description": "Fixed monthly subscription model — initial assessment plus all follow-ups and reissues bundled into one fee.", "specialties": '["Chronic pain", "Anxiety", "PTSD", "Insomnia"]', "consultation_fee_gbp": 50, "consultation_style": "Video only — £50/month subscription includes unlimited follow-ups.", "cqc_report_url": "https://www.cqc.org.uk/location/1-12824987520", "verified": True},
    {"name": "Releaf", "location": "Cambridge", "website": "https://releaf.co.uk", "description": "All-in-one subscription bundling consultations, prescription delivery and medication into a single monthly fee.", "specialties": '["Chronic pain", "Anxiety", "Sleep disorders", "ADHD"]', "consultation_fee_gbp": 50, "consultation_style": "Video appointments only; medication delivered to your door.", "cqc_report_url": "https://www.cqc.org.uk/location/1-13219048721", "verified": True},
    {"name": "Curaleaf Clinic", "location": "Stoke-on-Trent / online UK-wide", "website": "https://curaleafclinic.com", "description": "Specialist team across pain, neurology and mental health; vertically integrated with Curaleaf Pharmacy.", "specialties": '["Chronic pain", "Anxiety", "PTSD", "Neurological", "Oncology"]', "consultation_fee_gbp": 100, "consultation_style": "Video first appointment, in-person follow-ups at Stoke-on-Trent.", "cqc_report_url": "https://www.cqc.org.uk/location/1-10148720913", "verified": True},
    {"name": "Alternaleaf", "location": "London (online UK-wide)", "website": "https://alternaleaf.co.uk", "description": "Australian-origin clinic that launched UK operations in 2024 — fast online triage and prescriber assignment.", "specialties": '["Chronic pain", "Anxiety", "ADHD", "Endometriosis"]', "consultation_fee_gbp": 75, "consultation_style": "Video only — online triage matches you to a specialist within 48 hours.", "cqc_report_url": "https://www.cqc.org.uk/location/1-14782693014", "verified": True},
    {"name": "Cantourage Clinic UK", "location": "London", "website": "https://cantourageclinic.co.uk", "description": "UK arm of German licensed producer Cantourage; consultants across pain, mental-health and neurology.", "specialties": '["Chronic pain", "Anxiety", "Migraine", "Fibromyalgia"]', "consultation_fee_gbp": 95, "consultation_style": "Video appointments UK-wide.", "cqc_report_url": "https://www.cqc.org.uk/location/1-13598274210", "verified": True},
    {"name": "Integro Medical Cannabis Clinics", "location": "Reading, Berkshire", "website": "https://integroclinics.com", "description": "Specialist clinic with a long-standing focus on chronic pain and complex multi-morbidity cases.", "specialties": '["Chronic pain", "Fibromyalgia", "Cancer pain", "Neuropathic pain"]', "consultation_fee_gbp": 120, "consultation_style": "Initial in-person assessment at Reading; video for follow-ups.", "cqc_report_url": "https://www.cqc.org.uk/location/1-11248702341", "verified": True},
    {"name": "Birmingham Cannabis Clinic", "location": "Birmingham", "website": "https://birminghamcannabisclinic.com", "description": "Independent Midlands-based clinic offering in-person and remote appointments for medical cannabis assessment.", "specialties": '["Chronic pain", "Anxiety", "Insomnia"]', "consultation_fee_gbp": 110, "consultation_style": "In-person at Birmingham, or video for return patients.", "verified": False},
    {"name": "Onyx Medical Cannabis Clinic", "location": "London", "website": "https://onyxmedical.co.uk", "description": "Boutique private clinic with same-week appointments and follow-up via secure messaging.", "specialties": '["Chronic pain", "Anxiety", "PTSD"]', "consultation_fee_gbp": 200, "consultation_style": "Concierge model — in-person London or video, with messaging support.", "verified": False},
    {"name": "LVL Health", "location": "London", "website": "https://lvlhealth.uk", "description": "Patient-membership model with bundled consultations and an in-app symptom tracker.", "specialties": '["Chronic pain", "Sleep disorders", "Anxiety"]', "consultation_fee_gbp": 80, "consultation_style": "Video only via mobile app — includes built-in symptom tracking.", "verified": False},
    {"name": "Cancard Wellford Clinic", "location": "Online UK-wide", "website": "https://wellfordmedical.co.uk", "description": "Online-first clinic associated with the Cancard patient advocacy programme; focus on accessibility.", "specialties": '["Chronic pain", "Anxiety", "Inflammatory bowel disease"]', "consultation_fee_gbp": 60, "consultation_style": "Video appointments UK-wide.", "verified": False},
]

# ── Terpenes ──────────────────────────────────────────────────────────────────

TERPENES = [
    ("Myrcene", "Earthy, musky, herbal", "herbal, clove"),
    ("Limonene", "Citrus, fresh, uplifting", "lemon, orange"),
    ("Caryophyllene", "Spicy, peppery, woody", "pepper, clove"),
    ("Linalool", "Floral, lavender, calming", "lavender"),
    ("Pinene", "Pine, sharp, fresh", "pine, rosemary"),
    ("Humulene", "Earthy, woody, hoppy", "hops"),
    ("Terpinolene", "Herbal, floral, piney", "nutmeg, lilac"),
    ("Ocimene", "Sweet, herbal, woody", "mint, parsley"),
    ("Bisabolol", "Floral, sweet, gentle", "chamomile"),
    ("Valencene", "Citrus, sweet, fresh", "orange, grapefruit"),
]

# ── Seed users (for reviews) ─────────────────────────────────────────────────

SEED_USERS = [
    "patient_alex",
    "patient_beth",
    "patient_charlie",
    "patient_dana",
    "patient_evan",
    "patient_fiona",
    "patient_george",
    "patient_hannah",
]


async def seed():
    print("Dropping and recreating all tables...")
    async with engine.begin() as conn:
        if settings.is_sqlite:
            # SQLite has no FK enforcement during drop_all by default,
            # and our cycle (users.pinned_strain_id ↔ strains.submitted_by_id)
            # doesn't trip its dependency sort.
            await conn.run_sync(Base.metadata.drop_all)
        else:
            # Postgres: drop the whole public schema in one CASCADE so we
            # don't have to topologically sort tables — sidesteps the cycle.
            await conn.execute(text("DROP SCHEMA public CASCADE"))
            await conn.execute(text("CREATE SCHEMA public"))
            await conn.execute(text("GRANT ALL ON SCHEMA public TO public"))
        await conn.run_sync(Base.metadata.create_all)

    async with async_session() as db:

        # ── Growers ───────────────────────────────────────────────────────
        print("Seeding growers...")
        grower_objs = []
        for g in GROWERS:
            grower = Grower(**g)
            db.add(grower)
            grower_objs.append(grower)
        await db.flush()

        # ── Pharmacies ────────────────────────────────────────────────────
        print(f"Seeding {len(PHARMACIES)} pharmacies...")
        for p in PHARMACIES:
            db.add(Pharmacy(**p))
        await db.flush()

        # ── Clinics ───────────────────────────────────────────────────────
        print(f"Seeding {len(CLINICS)} clinics...")
        for c in CLINICS:
            db.add(Clinic(**c))
        await db.flush()

        # ── Terpenes ──────────────────────────────────────────────────────
        print("Seeding terpenes...")
        terpene_objs = []
        for name, desc, aroma in TERPENES:
            t = Terpene(name=name, description=desc, aroma_notes=aroma)
            db.add(t)
            terpene_objs.append(t)
        await db.flush()

        # ── Strains ───────────────────────────────────────────────────────
        print("Seeding strains...")
        strain_objs = []
        for name, stype, grower_idx, aliases, genetics in STRAINS:
            s = Strain(
                name=name,
                strain_type=stype.value,
                aliases=aliases,
                genetics=genetics,
                description=f"Premium medical cannabis strain by {grower_objs[grower_idx].name}.",
                grower_id=grower_objs[grower_idx].id,
                approved=True,
            )
            db.add(s)
            strain_objs.append(s)
        await db.flush()

        # Map grower name → irradiation default. Reflects real UK 2026
        # practice: Bedrocan flower is steam-sterilised, not gamma-irradiated;
        # most large North-American producers gamma-irradiate by default.
        # Anything not listed gets a randomised value below.
        IRRADIATION_BY_GROWER = {
            "Bedrocan": False,
            "Glass Pharms": False,
            "Tilray": True,
            "Aurora": True,
            "BOL Pharma": True,
            "Khiron": True,
            "Fotmer": True,
            "Curaleaf": True,
        }
        grower_by_id = {g.id: g.name for g in grower_objs}

        # ── Batches ───────────────────────────────────────────────────────
        print("Seeding batches...")
        # Pre-pull pharmacy IDs so each batch can be assigned to a dispensing
        # pharmacy — drives the "Available Stock" section on the pharmacy page.
        pharm_ids_result = await db.execute(select(Pharmacy.id))
        pharmacy_ids = [r[0] for r in pharm_ids_result.all()]
        batch_objs = []
        for i, strain in enumerate(strain_objs):
            thc = round(random.uniform(14.0, 28.0), 1)
            cbd = round(random.uniform(0.0, 2.0), 1)
            grower_name = grower_by_id.get(strain.grower_id, "")
            irradiated = IRRADIATION_BY_GROWER.get(grower_name)
            if irradiated is None:
                # ~70/30 split for growers without a fixed default.
                irradiated = random.random() < 0.7
            batch = Batch(
                strain_id=strain.id,
                grower_id=strain.grower_id,
                batch_number=f"BN-2026-{i+1:03d}",
                thc_percentage=thc,
                cbd_percentage=cbd,
                tested_date=date(2026, random.randint(1, 3), random.randint(1, 28)),
                irradiated=irradiated,
                dispensing_pharmacy_id=(random.choice(pharmacy_ids) if pharmacy_ids else None),
                approved=True,
            )
            db.add(batch)
            batch_objs.append(batch)
        await db.flush()

        # ── Batch terpene profiles ────────────────────────────────────────
        print("Seeding terpene profiles...")
        for batch in batch_objs:
            chosen = random.sample(terpene_objs, k=random.randint(2, 5))
            for t in chosen:
                bt = BatchTerpene(
                    batch_id=batch.id,
                    terpene_id=t.id,
                    percentage=round(random.uniform(0.1, 1.8), 2),
                )
                db.add(bt)
        await db.flush()

        # ── Users ─────────────────────────────────────────────────────────
        # Preset avatars from frontend/src/lib/avatars.ts — same DiceBear
        # avataaars seeds the picker offers, so every seed user starts with
        # a valid "picked" icon.
        print("Seeding users...")
        AVATAR_PRESET_SEEDS = [
            "Astra", "Bramble", "Citrus", "Dune", "Ember", "Fox",
            "Glacier", "Halo", "Iris", "Jet", "Koa", "Lumen",
            "Marigold", "Nimbus", "Onyx", "Pip", "Quill", "Rune",
            "Sage", "Tide", "Umber", "Vega", "Willow", "Zen",
        ]
        def _preset_avatar(seed: str) -> str:
            return f"https://api.dicebear.com/9.x/avataaars/svg?seed={seed}&radius=50"

        user_objs = []
        for uname in SEED_USERS:
            u = User(
                username=uname,
                email=f"{uname}@example.com",
                password_hash="$2b$12$seedhashnotforlogin000000000000000000000000000",
                avatar_url=_preset_avatar(random.choice(AVATAR_PRESET_SEEDS)),
                is_verified=True,
            )
            db.add(u)
            user_objs.append(u)
        await db.flush()

        # ── Reviews ───────────────────────────────────────────────────────
        print("Seeding reviews...")

        NARRATIVES = [
            "Absolutely stunning buds with deep purple hues and orange pistils. The aroma is incredibly complex with notes of berry, earth, and a hint of spice. The smoke is smooth and the effects are perfectly balanced — euphoric yet relaxing. Top-notch quality. The cure is perfect and the trichome coverage is exceptional.",
            "Really impressed with this batch. Dense, well-trimmed nugs with a strong citrus aroma. The effects come on quickly and last a good 3 hours. Great for evening use when you need to wind down after a long day.",
            "Decent quality but not the best I've had from this grower. The moisture level was slightly off — a bit too dry. Flavour was earthy with pine notes. Effects were mild but consistent. Would still recommend for daytime use.",
            "This is my go-to strain for managing chronic pain. The effects are deeply relaxing without being sedating. Beautiful frosty buds with a sweet, almost candy-like aroma. Excellent batch consistency.",
            "Very potent batch. Started with a cerebral uplift that gradually transitioned into full body relaxation. The flavour profile is complex — herbal, woody, with a peppery finish. One of the better batches I've reviewed this year.",
            "Good all-rounder. Nice bag appeal with tight, compact buds. The aroma is subtle but pleasant — earthy with floral undertones. Effects are balanced and manageable. Perfect for patients new to medical cannabis.",
            "Outstanding quality. The terpene profile on this batch is remarkable — strong limonene presence giving it a bright citrus flavour. Effects are uplifting and creative. Highly recommend for anxiety management.",
            "Consistent quality from this grower as always. The buds are perfectly cured with excellent moisture retention. Smooth smoke, no harshness. The effects are calming and great for sleep.",
        ]

        # Placeholder photo URLs
        PLACEHOLDER_PHOTO = "/images/strain-placeholder.png"

        EFFECTS_POOL = [
            # Same words as the review form (app/services/vocab.py)
            "Relaxed", "Euphoric", "Creative", "Sleepy", "Couch-Locked",
            "Focused", "Happy", "Hungry", "Energetic", "Motivated",
            "Amused", "Giggly", "Tingly", "Aroused", "Chatty",
        ]

        FLAVOURS_POOL = [
            "Citrus", "Honey", "Sweet", "Earthy", "Pine",
            "Berry", "Spicy", "Woody", "Herbal", "Floral",
            "Peppery", "Diesel", "Tropical", "Mint", "Vanilla",
            "Gassy", "Skunky", "Cheese", "Lemon", "Grape",
        ]

        CONDITIONS_POOL = [
            "Anxiety", "Insomnia", "Chronic Pain", "Depression",
            "PTSD", "Migraines", "Nausea", "ADHD",
            "Muscle Spasms", "Appetite Loss", "Arthritis",
            "Fibromyalgia", "Epilepsy", "Inflammation",
        ]

        review_count = 0
        for batch in batch_objs:
            # Each batch gets 2-6 reviews from random users
            reviewers = random.sample(user_objs, k=random.randint(2, min(6, len(user_objs))))
            for user in reviewers:
                chosen_effects = random.sample(EFFECTS_POOL, k=3)
                chosen_flavours = random.sample(FLAVOURS_POOL, k=3)
                chosen_condition = random.choice(CONDITIONS_POOL)

                r = Review(
                    user_id=user.id,
                    batch_id=batch.id,
                    appearance_rating=random.randint(2, 5),
                    aroma_rating=random.randint(2, 5),
                    moisture_rating=random.randint(2, 5),
                    flavour_rating=random.randint(2, 5),
                    effect_rating=random.randint(2, 5),
                    written_narrative=random.choice(NARRATIVES),
                    photo_product_url=PLACEHOLDER_PHOTO,
                    photo_closeup_url=PLACEHOLDER_PHOTO,
                    photo_packaging_url=PLACEHOLDER_PHOTO,
                    effects=json.dumps(chosen_effects),
                    flavours=json.dumps(chosen_flavours),
                    confirmed_own_experience=True,
                    confirmed_medical_only=True,
                    status=ReviewStatus.APPROVED.value,
                    helpful_votes=random.randint(0, 45),
                )
                db.add(r)
                await db.flush()

                # Add condition rating
                cr = ConditionRating(
                    review_id=r.id,
                    condition_name=chosen_condition,
                    efficacy_rating=random.randint(2, 5),
                )
                db.add(cr)
                review_count += 1
        await db.flush()

        # ── Sibling batches for trend-demo ────────────────────────────────
        # Add a SECOND (newer) batch for a handful of strains so the
        # "quality trend" line on card backs actually has data to render.
        # Ratings on the new batch are targeted to produce each of the three
        # trend states — improving, steady, declining — so all colours show
        # up somewhere in the catalogue.
        print("Seeding sibling batches for trend demo...")
        trend_scenarios = [
            # (strain index, rating min, rating max) — original seed reviews
            # land in randint(2,5) → mean ~3.5, so anchor bands around that.
            (0, 4, 5),   # improving
            (5, 4, 5),   # improving
            (10, 3, 4),  # steady
            (15, 3, 4),  # steady
            (20, 1, 2),  # declining
            (25, 1, 2),  # declining
        ]
        sibling_count = 0
        for idx, rmin, rmax in trend_scenarios:
            if idx >= len(strain_objs):
                continue
            strain = strain_objs[idx]
            grower_name = grower_by_id.get(strain.grower_id, "")
            irradiated = IRRADIATION_BY_GROWER.get(grower_name)
            if irradiated is None:
                irradiated = random.random() < 0.7
            new_batch = Batch(
                strain_id=strain.id,
                grower_id=strain.grower_id,
                batch_number=f"BN-2026-{idx+1:03d}B",
                thc_percentage=round(random.uniform(14.0, 28.0), 1),
                cbd_percentage=round(random.uniform(0.0, 2.0), 1),
                tested_date=date(2026, random.randint(5, 7), random.randint(1, 28)),
                irradiated=irradiated,
                dispensing_pharmacy_id=(random.choice(pharmacy_ids) if pharmacy_ids else None),
                approved=True,
            )
            db.add(new_batch)
            await db.flush()
            sibling_count += 1

            for t in random.sample(terpene_objs, k=random.randint(2, 5)):
                db.add(BatchTerpene(
                    batch_id=new_batch.id,
                    terpene_id=t.id,
                    percentage=round(random.uniform(0.1, 1.8), 2),
                ))

            reviewers = random.sample(user_objs, k=random.randint(3, min(4, len(user_objs))))
            for user in reviewers:
                r = Review(
                    user_id=user.id,
                    batch_id=new_batch.id,
                    appearance_rating=random.randint(rmin, rmax),
                    aroma_rating=random.randint(rmin, rmax),
                    moisture_rating=random.randint(rmin, rmax),
                    flavour_rating=random.randint(rmin, rmax),
                    effect_rating=random.randint(rmin, rmax),
                    written_narrative=random.choice(NARRATIVES),
                    photo_product_url=PLACEHOLDER_PHOTO,
                    photo_closeup_url=PLACEHOLDER_PHOTO,
                    photo_packaging_url=PLACEHOLDER_PHOTO,
                    effects=json.dumps(random.sample(EFFECTS_POOL, k=3)),
                    flavours=json.dumps(random.sample(FLAVOURS_POOL, k=3)),
                    confirmed_own_experience=True,
                    confirmed_medical_only=True,
                    status=ReviewStatus.APPROVED.value,
                    helpful_votes=random.randint(0, 45),
                )
                db.add(r)
                await db.flush()
                db.add(ConditionRating(
                    review_id=r.id,
                    condition_name=random.choice(CONDITIONS_POOL),
                    efficacy_rating=random.randint(rmin, rmax),
                ))
                review_count += 1
        await db.flush()

        await db.commit()
        print(
            f"\nSeed complete:\n"
            f"  {len(grower_objs)} growers\n"
            f"  {len(terpene_objs)} terpenes\n"
            f"  {len(strain_objs)} strains\n"
            f"  {len(batch_objs) + sibling_count} batches ({sibling_count} sibling for trend demo)\n"
            f"  {len(user_objs)} users\n"
            f"  {review_count} reviews"
        )


if __name__ == "__main__":
    asyncio.run(seed())
