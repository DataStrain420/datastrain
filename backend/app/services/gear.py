"""What equipment and supplier listings can be, and what reviewers score.

Equipment for smoking (pipes, bongs, papers) is left out on purpose: smoking
prescribed cannabis is illegal in the UK. Suppliers are shops that sell
equipment, never cannabis; pharmacies have their own pages.

Keep in step with frontend/src/lib/gear.ts.
"""

from app.models import GearKind

CATEGORIES: dict[str, dict[str, str]] = {
    GearKind.EQUIPMENT.value: {
        "dry-herb-vaporiser": "Dry herb vaporisers",
        "grinder": "Grinders",
        "storage": "Storage",
        "cleaning": "Cleaning",
        "accessory": "Parts and accessories",
    },
    GearKind.SUPPLIER.value: {
        "online-shop": "Online shops",
        "high-street-shop": "High street shops",
        "manufacturer": "Direct from the maker",
    },
}

CATEGORY_LABELS: dict[str, str] = {
    slug: label for group in CATEGORIES.values() for slug, label in group.items()
}

# Scored 1-5 alongside the overall rating. All are required.
RATING_KEYS: dict[str, tuple[str, ...]] = {
    GearKind.EQUIPMENT.value: ("performance", "build_quality", "ease_of_use", "value"),
    GearKind.SUPPLIER.value: ("delivery", "accuracy", "customer_service", "value"),
}
