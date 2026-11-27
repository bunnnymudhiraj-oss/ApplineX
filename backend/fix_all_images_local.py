import os
import django

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'applinex.settings')
django.setup()

from apps.appliances.models import Appliance, Category

CATEGORY_FALLBACK_IMAGES = {
    'refrigerators': [
        '/images/products/french_door_fridge_clean.jpg',
        '/images/products/samsung_refrigerator.jpg',
        '/images/products/lg_refrigerator.jpg',
        '/images/products/whirlpool_refrigerator.jpg',
        '/images/products/single_door_refrigerator.jpg',
        '/images/products/black_refrigerator.jpg',
        '/images/products/bosch_refrigerator.jpg',
        '/images/products/haier_refrigerator.jpg'
    ],
    'washing-machines': [
        '/images/products/front_load_washer_clean.jpg',
        '/images/products/top_load_washer_clean.jpg',
        '/images/products/bosch_washing_machine.jpg',
        '/images/products/samsung_washing_machine.jpg',
        '/images/products/washer_dryer_combo.jpg',
        '/images/products/black_washing_machine.jpg',
        '/images/products/godrej_washing_machine.jpg',
        '/images/products/ifb_washing_machine.jpg'
    ],
    'smart-tvs': [
        '/images/products/qled_tv_clean.jpg',
        '/images/products/sony_tv.jpg',
        '/images/products/lg_tv.jpg',
        '/images/products/samsung_tv.jpg',
        '/images/products/premium_65_tv.jpg',
        '/images/products/oneplus_tv.jpg',
        '/images/products/hisense_tv.jpg',
        '/images/products/xiaomi_tv.jpg'
    ],
    'air-conditioners': [
        '/images/products/carrier_ac.jpg',
        '/images/products/bluestar_ac.jpg'
    ],
    'ro-dispensers': [
        '/images/products/ro_purifier_clean.jpg',
        '/images/products/kent_ro.jpg',
        '/images/products/aquaguard_ro.jpg',
        '/images/products/pureit_ro.jpg',
        '/images/products/livpure_ro.jpg',
        '/images/products/aosmith_ro.jpg',
        '/images/products/havells_ro.jpg',
        '/images/products/bluestar_ro.jpg'
    ],
    'microwaves-ovens': [
        '/images/products/microwave_oven_clean.jpg',
        '/images/products/samsung_microwave.jpg',
        '/images/products/lg_microwave.jpg',
        '/images/products/godrej_microwave.jpg',
        '/images/products/ifb_microwave.jpg',
        '/images/products/panasonic_microwave.jpg'
    ],
    'dishwashers': [
        '/images/products/bosch_dishwasher_clean.jpg',
        '/images/products/builtin_dishwasher_clean.jpg',
        '/images/products/faber_dishwasher.jpg',
        '/images/products/godrej_dishwasher.jpg',
        '/images/products/samsung_dishwasher.jpg',
        '/images/products/whirlpool_dishwasher.jpg'
    ],
    'air-purifiers': [
        '/images/products/dyson_purifier_clean.jpg',
        '/images/products/purivortex_px500.jpg',
        '/images/products/generic_hepa_2025.jpg',
        '/images/products/qubo_q400.jpg',
        '/images/products/xshaped_hepa_purifier.jpg'
    ],
    'air-coolers': [
        '/images/products/tower_air_cooler_clean.jpg'
    ],
    'vacuum-cleaners': [
        '/images/products/cordless_stick_vacuum_clean.jpg',
        '/images/products/robot_vacuum_clean.jpg'
    ],
    'water-heaters': [
        '/images/products/water_heater_clean.jpg'
    ],
    'laptops-wfh': [
        '/images/products/macbook_pro_clean.jpg',
        '/images/products/thinkpad_laptop_clean.jpg',
        '/images/products/monitor_4k_clean.jpg'
    ],
    'living-room': [
        '/images/products/combo_1bhk_pack.jpg',
        '/images/products/combo_summer_chill.jpg',
        '/images/products/combo_wfh_suite.jpg',
        '/images/products/qled_tv_clean.jpg'
    ],
    'bedroom-essentials': [
        '/images/products/combo_1bhk_pack.jpg',
        '/images/products/french_door_fridge_clean.jpg'
    ],
    'dining-furniture': [
        '/images/products/combo_1bhk_pack.jpg'
    ],
    'study-office-furniture': [
        '/images/products/combo_wfh_suite.jpg',
        '/images/products/monitor_4k_clean.jpg'
    ],
    'inverters-power': [
        '/images/products/water_heater_clean.jpg'
    ],
    'small-kitchen': [
        '/images/products/air_fryer_clean.jpg',
        '/images/products/electric_kettle_clean.jpg',
        '/images/products/espresso_maker_clean.jpg'
    ],
    'induction-cooktops': [
        '/images/products/induction_cooktop_clean.jpg'
    ],
    'irons-steamers': [
        '/images/products/steam_iron_clean.jpg'
    ],
    'fans': [
        '/images/products/ceiling_fan_clean.jpg'
    ],
    'soundbars-audio': [
        '/images/products/soundbar_surround_clean.jpg'
    ],
    'appliance-combos': [
        '/images/products/combo_1bhk_pack.jpg',
        '/images/products/combo_summer_chill.jpg',
        '/images/products/combo_wfh_suite.jpg'
    ]
}

def fix_all_images():
    updated = 0
    appliances = Appliance.objects.all()
    for app in appliances:
        slug = app.category.slug if app.category else 'appliances'
        url = app.image_url or ''
        
        # Check if URL is external, empty, or unverified
        is_external = url.startswith('http://') or url.startswith('https://') or not url.startswith('/images/')
        
        if is_external:
            pool = CATEGORY_FALLBACK_IMAGES.get(slug, ['/images/products/combo_1bhk_pack.jpg'])
            chosen_img = pool[app.id % len(pool)]
            app.image_url = chosen_img
            app.gallery_images = [chosen_img]
            app.save(update_fields=['image_url', 'gallery_images'])
            updated += 1

    print(f"Successfully updated {updated} appliances to verified local images.")

if __name__ == '__main__':
    fix_all_images()

