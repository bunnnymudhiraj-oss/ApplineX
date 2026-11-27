import os
import sys
import django
from PIL import Image, ImageOps, ImageFilter

sys.path.append(r'c:/Users/schos/Downloads/APPLINEX/APPLINEX-3/APPLINEX-3/backend')
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'applinex.settings')
django.setup()

from apps.appliances.models import Appliance, Category
from django.conf import settings

poster_path = r'C:/Users/schos/.gemini/antigravity/brain/afa9eee3-516f-4c7e-b694-09b20035b403/.user_uploaded/media_1793944494225_5bbb5b3e.jpg'
poster = Image.open(poster_path)

frontend_products_dir = r'C:/Users/schos/Downloads/APPLINEX/APPLINEX-3/APPLINEX-3/frontend/public/images/products'
frontend_cats_dir = r'C:/Users/schos/Downloads/APPLINEX/APPLINEX-3/APPLINEX-3/frontend/public/images/mockup-cats'
backend_media_appliances = os.path.join(settings.MEDIA_ROOT, 'appliances')
backend_media_cats = os.path.join(settings.MEDIA_ROOT, 'categories')

os.makedirs(frontend_products_dir, exist_ok=True)
os.makedirs(frontend_cats_dir, exist_ok=True)
os.makedirs(backend_media_appliances, exist_ok=True)
os.makedirs(backend_media_cats, exist_ok=True)

# 1. Save full collection poster to categories
poster_clean = poster.copy()
cat_filenames = [
    'washing_machines.jpg',
    'front_load_washer_clean.jpg',
    'cat_washer.png'
]

poster_clean.save(os.path.join(frontend_products_dir, 'washing_machines.jpg'), quality=95)
poster_clean.save(os.path.join(frontend_products_dir, 'front_load_washer_clean.jpg'), quality=95)
poster_clean.save(os.path.join(frontend_cats_dir, 'cat_washer.png'))
poster_clean.save(os.path.join(backend_media_cats, 'washing_machines.jpg'), quality=95)
print("Saved Category banner images.")

# 2. Define the 25 individual appliance models and their exact bounding boxes
models_meta = [
    # --- ROW 1 ---
    {
        "id": 100, "code": "APX-WM-001",
        "name": "Bosch 8.0 Kg 5 Star EcoSilence Drive Front Load Washing Machine",
        "box": (15, 50, 206, 194),
        "filename": "bosch_8kg_ecosilence_front_load.jpg"
    },
    {
        "id": 102, "code": "APX-WM-003",
        "name": "IFB 8.5/6.5 Kg 5 Star Inverter Washer Dryer Combo with Steam",
        "box": (215, 50, 407, 194),
        "filename": "ifb_8_5_washer_dryer_combo.jpg"
    },
    {
        "id": 81, "code": "WM-6010",
        "name": "UltraWash 10 Kg Washer Dryer Combo",
        "box": (416, 50, 607, 194),
        "filename": "ultrawash_10kg_combo.jpg"
    },
    {
        "id": 72, "code": "WM-6001",
        "name": "LG 8 Kg AI DD Front Load Washing Machine",
        "box": (615, 50, 807, 194),
        "filename": "lg_8kg_ai_dd.jpg"
    },
    {
        "id": 193, "code": "RM-HYD-067",
        "name": "Whirlpool Semi Automatic Washing Machine 7 Kg",
        "box": (816, 50, 1007, 194),
        "filename": "whirlpool_7kg_semi_automatic.jpg"
    },

    # --- ROW 2 ---
    {
        "id": 95, "code": "AP-WM-05",
        "name": "Samsung 7.0 Kg Fully Automatic Top Load Washing Machine with Wobble Tech",
        "box": (15, 201, 206, 322),
        "filename": "samsung_7kg_top_load_wobble.jpg"
    },
    {
        "id": 75, "code": "WM-6004",
        "name": "Bosch 8 Kg Serie 6 Front Load Washer",
        "box": (215, 201, 407, 331),
        "filename": "bosch_serie_6_8kg.jpg"
    },
    {
        "id": 80, "code": "WM-6009",
        "name": "NovaSpin 8 Kg Premium Black Front Load Washer",
        "box": (416, 201, 607, 331),
        "filename": "novaspin_8kg_black.jpg"
    },
    {
        "id": 148, "code": "RM-HYD-022",
        "name": "Fully Automatic Top Load Washing Machine 6.5 kg",
        "box": (615, 201, 807, 302),
        "filename": "fully_automatic_top_load_6_5kg.jpg"
    },
    {
        "id": 73, "code": "WM-6002",
        "name": "Samsung 8 Kg EcoBubble Front Load Washer",
        "box": (816, 201, 1007, 292),
        "filename": "samsung_ecobubble_8kg.jpg"
    },

    # --- ROW 3 ---
    {
        "id": 159, "code": "RM-HYD-033",
        "name": "Premium Fully Automatic Washing Machine With Inbuilt Heater (8 Kg)",
        "box": (15, 322, 206, 419),
        "filename": "premium_8kg_with_heater.jpg"
    },
    {
        "id": 101, "code": "APX-WM-002",
        "name": "LG 7.0 Kg 5 Star Smart Inverter Fully Automatic Top Load Washer",
        "box": (215, 331, 407, 417),
        "filename": "lg_top_load_7kg.jpg"
    },
    {
        "id": 194, "code": "RM-HYD-068",
        "name": "Whirlpool Fully Automatic Top Load Washing Machine 7 kg",
        "box": (416, 331, 607, 376),
        "filename": "whirlpool_top_load_7kg.jpg"
    },
    {
        "id": 195, "code": "RM-HYD-069",
        "name": "Samsung Semi Automatic Washing Machine (8 Kg)",
        "box": (615, 302, 807, 387),
        "filename": "samsung_semi_automatic_8kg.jpg"
    },
    {
        "id": 74, "code": "WM-6003",
        "name": "IFB 7 Kg Senator WXS Front Load Washer",
        "box": (816, 292, 1007, 383),
        "filename": "ifb_senator_7kg.jpg"
    },

    # --- ROW 4 ---
    {
        "id": 76, "code": "WM-6005",
        "name": "Whirlpool 7.5 Kg Supreme Care Front Load",
        "box": (15, 419, 206, 502),
        "filename": "whirlpool_supreme_care_7_5kg.jpg"
    },
    {
        "id": 77, "code": "WM-6006",
        "name": "Haier 8 Kg Drum Wash Front Load Washer",
        "box": (215, 417, 407, 502),
        "filename": "haier_8kg.jpg"
    },
    {
        "id": 78, "code": "WM-6007",
        "name": "Godrej 7 Kg Eon Allure Front Load Washer",
        "box": (416, 376, 607, 502),
        "filename": "godrej_eon_allure_7kg.jpg"
    },
    {
        "id": 79, "code": "WM-6008",
        "name": "CleanMaster 7.5 Kg Fully Automatic Top Load",
        "box": (615, 387, 807, 502),
        "filename": "cleanmaster_7_5kg.jpg"
    },
    {
        "id": 158, "code": "RM-HYD-032",
        "name": "Bosch 9Kg Condenser Dryer",
        "box": (816, 383, 1007, 502),
        "filename": "bosch_9kg_condenser_dryer.jpg"
    },

    # --- ROW 5 ---
    {
        "id": 2, "code": "AP-9302",
        "name": "LG 8Kg Smart Condenser Dryer",
        "box": (15, 509, 206, 654),
        "filename": "lg_8kg_dryer.jpg"
    },
    {
        "id": 162, "code": "RM-HYD-036",
        "name": "Samsung 8Kg Heat Pump Dryer",
        "box": (215, 509, 407, 654),
        "filename": "samsung_8kg_dryer.jpg"
    },
    {
        "id": 147, "code": "RM-HYD-021",
        "name": "IFB 6.5Kg Front Load Washing Machine",
        "box": (416, 509, 607, 654),
        "filename": "ifb_6_5kg_front_load.jpg"
    },
    {
        "id": 177, "code": "RM-HYD-051",
        "name": "Whirlpool 6Kg Semi Automatic Washing Machine",
        "box": (615, 509, 807, 654),
        "filename": "whirlpool_6kg_semi_auto.jpg"
    },
    {
        "id": 138, "code": "RM-HYD-012",
        "name": "Haier 7Kg Condenser Dryer",
        "box": (816, 509, 1007, 654),
        "filename": "haier_7kg_dryer.jpg"
    },
]

# Process and save each of the 25 appliances
for item in models_meta:
    crop_box = item["box"]
    cell_img = poster.crop(crop_box)
    
    # Create a clean square image canvas with subtle white padding (800x800)
    canvas = Image.new('RGB', (800, 800), (255, 255, 255))
    
    # Calculate aspect-ratio preserving resize of the cropped cell
    cell_w, cell_h = cell_img.size
    ratio = min(740 / cell_w, 740 / cell_h)
    new_w = int(cell_w * ratio)
    new_h = int(cell_h * ratio)
    
    resized_cell = cell_img.resize((new_w, new_h), Image.Resampling.LANCZOS)
    
    # Paste centered
    offset_x = (800 - new_w) // 2
    offset_y = (800 - new_h) // 2
    canvas.paste(resized_cell, (offset_x, offset_y))
    
    # Save to frontend products folder
    target_frontend_path = os.path.join(frontend_products_dir, item["filename"])
    canvas.save(target_frontend_path, quality=95)
    
    # Save to backend media appliances folder
    target_backend_path = os.path.join(backend_media_appliances, item["filename"])
    canvas.save(target_backend_path, quality=95)
    
    # Also save as code-based name (e.g. APX-WM-001_wm.jpg) in both places for backward compatibility
    code_filename = f"{item['code']}_wm.jpg"
    canvas.save(os.path.join(frontend_products_dir, code_filename), quality=95)
    canvas.save(os.path.join(backend_media_appliances, code_filename), quality=95)
    
    # Update Django database
    try:
        appliance = Appliance.objects.get(id=item["id"])
        appliance.name = item["name"]
        appliance.image = f'appliances/{item["filename"]}'
        appliance.image_url = f'/images/products/{item["filename"]}'
        appliance.save(update_fields=['name', 'image', 'image_url'])
        print(f"Successfully updated Appliance ID={appliance.id} ({appliance.name}) -> {item['filename']}")
    except Appliance.DoesNotExist:
        print(f"Appliance ID {item['id']} not found!")

# Update Category ID 2
cat = Category.objects.filter(slug='washing-machines').first()
if cat:
    cat.image = 'categories/washing_machines.jpg'
    cat.image_url = '/images/products/washing_machines.jpg'
    cat.save(update_fields=['image', 'image_url'])
    print(f"Successfully updated Category: {cat.name} -> {cat.image_url}")

print("\nALL 25 WASHING MACHINE IMAGES HAVE BEEN CROPPED, OPTIMIZED, SAVED, AND PERSISTED IN DATABASE!")
