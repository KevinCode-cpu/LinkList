from app.services.category_mapper import CATEGORY_MAP, normalize_category

SERVICES = [

# ---------------- HOME ----------------

("home-daily-life","electrician","Electrician (Emergency)"),
("home-daily-life","plumber","Plumber (Leakage/Blockage)"),
("home-daily-life","carpenter","Carpenter (Small Fixes)"),
("home-daily-life","house_cleaning","House Cleaning"),
("home-daily-life","water_tank","Water Tank Cleaning"),
("home-daily-life","water_purifier","RO/Water Purifier Service"),
("home-daily-life","ac_repair","AC/Cooler Repair"),
("home-daily-life","washing_machine","Fridge/Washing Machine Repair"),
("home-daily-life","invertor_battery","Inverter/Battery Repair"),

# ---------------- EVENT ----------------

("event-occasion","tent_pandal","Tent & Pandal Setup"),
("event-occasion","tent_light","Tent + Lights (Marriage)"),
("event-occasion","sound_system_rent","Sound System Rental"),
("event-occasion","dj","DJ Services"),
("event-occasion","generator","Generator on Rent"),
("event-occasion","stage_decor","Stage Decoration"),
("event-occasion","chairs_tables","Chairs/Tables on Rent"),
("event-occasion","catering_helpers","Catering Helpers"),
("event-occasion","wedding_helpers","Wedding Helpers"),

# ---------------- TRANSPORT ----------------

("transport-logistics","outstation_driver","Driver for Outstation Trip"),
("transport-logistics","local_driver","Driver for Local City Trip"),
("transport-logistics","tempo","Tempo/Mini-Truck with Driver"),
("transport-logistics","goods_transport","Goods Transport (Local)"),
("transport-logistics","pickup_drop","Pickup & Drop Services"),
("transport-logistics","bike_delivery","Bike Delivery Helper"),
("transport-logistics","furniture_shifting","Furniture Shifting Labour"),

# ---------------- CONSTRUCTION ----------------

("construction-labour","daily_labour","Daily Wage Labour"),
("construction-labour","mason","Mason/Helper"),
("construction-labour","painter","Painter"),
("construction-labour","tile_worker","Tile Worker"),
("construction-labour","plastering","Plastering Worker"),
("construction-labour","scaffolding","Scaffolding Labour"),
("construction-labour","demolition","Demolition Helper"),

# ---------------- RENTAL ----------------

("rental-resources","drill_machine","Drilling Machine on Rent"),
("rental-resources","welding_machine","Welding Machine on Rent"),
("rental-resources","cutting_machine","Cutting Machine on Rent"),
("rental-resources","ladder","Ladders on Rent"),
("rental-resources","water_pump","Water Pumps on Rent"),
("rental-resources","trolley","Trolleys/Hand Carts"),
("rental-resources","camera","Camera/Tripod for Events"),

# ---------------- COMMERCIAL ----------------

("commercial-business","shop_helper","Shop Helper"),
("commercial-business","night_guard","Night Guard"),
("commercial-business","warehouse_helper","Warehouse Helper"),
("commercial-business","loading_staff","Loading/Unloading Staff"),
("commercial-business","commercial_cleaning","Commercial Cleaning Staff"),
("commercial-business","billing_assistant","Billing Assistant"),

# ---------------- RURAL ----------------

("rural-semi-urban","tractor","Tractor with Driver"),
("rural-semi-urban","harvesting","Harvesting Labour"),
("rural-semi-urban","irrigation","Irrigation Helper"),
("rural-semi-urban","borewell","Borewell Helper"),
("rural-semi-urban","farm_fencing","Farm Fencing Labour"),
("rural-semi-urban","pesticide","Pesticide Spraying"),

# ---------------- PERSONAL ----------------

("personal-care","elderly_caretaker","Elderly Caretaker"),
("personal-care","patient_helper","Patient Helper"),
("personal-care","home_nurse","Home Nurse"),
("personal-care","baby_sitter","Babysitter"),

# ---------------- UTILITY ----------------

("utility-government","electricity_meter","Electricity Meter Helper"),
("utility-government","internet_installer","Internet Installer"),
("utility-government","cctv_installation","CCTV Installation"),
("utility-government","solar_panel","Solar Panel Helper"),
("utility-government","mobile_tower","Mobile Tower Helper"),

]


def normalize_service_key(value: str) -> str:
    return value.strip().lower().replace("-", "_")


def service_terms(key: str, label: str) -> set[str]:
    return {key, key.replace("_", " "), label.lower(), *CATEGORY_MAP.get(normalize_category(key), ())}


def canonical_service_key(value: str) -> str | None:
    value = value.strip().lower()
    normalized = normalize_service_key(value)
    for _, key, label in SERVICES:
        if normalized == key or value in service_terms(key, label):
            return key
    return None


def service_label(value: str | None) -> str | None:
    key = canonical_service_key(value) if value else None
    return next((label for _, item, label in SERVICES if item == key), value)
