import os
import django

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'applinex.settings')
django.setup()

from apps.appliances.models import Appliance, Category

UNIQUE_PRODUCT_IMAGES = {
    # --- REFRIGERATORS & FREEZERS ---
    'AP-9301': '/images/products/french_door_fridge_clean.jpg',
    'APX-REF-001': '/images/products/lg_refrigerator.jpg',
    'APX-REF-002': '/images/products/samsung_refrigerator.jpg',
    'AP-REF-05': '/images/products/whirlpool_refrigerator.jpg',
    'APX-REF-003': '/images/products/whirlpool_refrigerator.jpg',
    'APX-REF-004': '/images/products/french_door_fridge_clean.jpg',

    # --- WASHING MACHINES ---
    'AP-9302': '/images/products/front_load_washer_clean.jpg',
    'AP-WM-05': '/images/products/samsung_washing_machine.jpg',
    'APX-WM-001': '/images/products/bosch_washing_machine.jpg',
    'APX-WM-002': '/images/products/top_load_washer_clean.jpg',
    'APX-WM-003': '/images/products/washer_dryer_combo.jpg',

    # --- AIR CONDITIONERS ---
    'AP-9303': '/images/products/carrier_ac.jpg',
    'APX-AC-001': '/images/products/carrier_ac.jpg',
    'APX-AC-002': '/images/products/bluestar_ac.jpg',

    # --- TELEVISIONS ---
    'APX-TV-001': '/images/products/sony_tv.jpg',
    'APX-TV-002': '/images/products/lg_tv.jpg',
    'TV-5010': '/images/products/qled_tv_clean.jpg',

    # --- WATER PURIFIERS ---
    'APX-RO-001': '/images/products/kent_ro.jpg',
    'APX-RO-002': '/images/products/aquaguard_ro.jpg',
    'LIV-BOLT-001': '/images/products/livpure_ro.jpg',

    # --- MICROWAVE OVENS ---
    'APX-MW-001': '/images/products/samsung_microwave.jpg',
    'APX-MW-002': '/images/products/lg_microwave.jpg',
    'AP-9304': '/images/products/microwave_oven_clean.jpg',

    # --- INDUCTION COOKTOPS ---
    'AP-KIT-03': '/images/products/induction_cooktop_clean.jpg',
    'APX-IND-001': '/images/products/induction_cooktop_clean.jpg',

    # --- AIR PURIFIERS ---
    'APX-AP-001': '/images/products/dyson_purifier_clean.jpg',
    'APX-AP-002': '/images/products/qubo_q400.jpg',

    # --- AIR COOLERS ---
    'APX-CL-001': '/images/products/tower_air_cooler_clean.jpg',

    # --- VACUUM CLEANERS ---
    'APX-VC-001': '/images/products/cordless_stick_vacuum_clean.jpg',
    'APX-VC-002': '/images/products/robot_vacuum_clean.jpg',

    # --- DISHWASHERS ---
    'APX-DW-001': '/images/products/bosch_dishwasher_clean.jpg',
    'DW-1010': '/images/products/builtin_dishwasher_clean.jpg',

    # --- WATER HEATERS & GEYSERS ---
    'APX-WH-001': '/images/products/water_heater_clean.jpg',

    # --- KITCHEN SMALL APPLIANCES ---
    'AP-KIT-01': '/images/products/air_fryer_clean.jpg',
    'AP-KIT-02': '/images/products/espresso_maker_clean.jpg',
    'APX-KIT-001': '/images/products/electric_kettle_clean.jpg',

    # --- FANS ---
    'APX-FAN-001': '/images/products/ceiling_fan_clean.jpg',

    # --- IRONS ---
    'APX-IRN-001': '/images/products/steam_iron_clean.jpg',

    # --- AUDIO & ENTERTAINMENT ---
    'AP-AUD-01': '/images/products/soundbar_surround_clean.jpg',
    'AP-AUD-02': '/images/products/soundbar_surround_clean.jpg',
    'APX-AUD-001': '/images/products/soundbar_surround_clean.jpg',

    # --- WFH TECH & LAPTOPS ---
    'AP-WFH-01': '/images/products/macbook_pro_clean.jpg',
    'AP-WFH-02': '/images/products/thinkpad_laptop_clean.jpg',
    'AP-WFH-03': '/images/products/monitor_4k_clean.jpg',

    # --- COMBOS & PACKAGES ---
    'AP-CMB-01': '/images/products/combo_1bhk_pack.jpg',
    'AP-CMB-02': '/images/products/combo_summer_chill.jpg',
    'AP-CMB-03': '/images/products/combo_wfh_suite.jpg',
}

def apply_clean_images():
    count = 0
    for code, img_path in UNIQUE_PRODUCT_IMAGES.items():
        try:
            app = Appliance.objects.get(appliance_code=code)
            app.image_url = img_path
            app.gallery_images = [img_path]
            app.save()
            count += 1
            print(f"Updated {code} -> {img_path}")
        except Appliance.DoesNotExist:
            pass

    print(f"Applied clean images to {count} appliances.")

if __name__ == '__main__':
    apply_clean_images()
