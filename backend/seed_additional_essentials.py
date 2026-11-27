import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'applinex.settings')

import django
django.setup()

from apps.appliances.models import Category, Appliance, ApplianceUnit

def seed_additional_essentials():
    print("[INFO] Seeding TV Unit, 5/6 Seater Sofas, Storage Racks, Drying Stands & Inverters...")

    cat_living, _ = Category.objects.get_or_create(
        slug='living-room',
        defaults={'name': 'Living Room & Comfort', 'icon_name': 'Sofa'}
    )
    cat_kitchen, _ = Category.objects.get_or_create(
        slug='small-kitchen',
        defaults={'name': 'Kitchen Small Appliances', 'icon_name': 'Coffee'}
    )
    cat_irons, _ = Category.objects.get_or_create(
        slug='irons-steamers',
        defaults={'name': 'Irons & Garment Steamers', 'icon_name': 'Wind'}
    )
    cat_inverter, _ = Category.objects.get_or_create(
        slug='inverters-power',
        defaults={
            'name': 'Power Inverters & Backup',
            'slug': 'inverters-power',
            'icon_name': 'Zap',
            'description': 'Pure sine wave home inverters & tall tubular batteries for 24/7 uninterrupted power.',
            'image_url': 'https://images.unsplash.com/photo-1558441719-8b489c63f7d1?w=600&auto=format&fit=crop&q=80'
        }
    )

    items = [
        {
            'appliance_code': 'FURN-TVU-001',
            'name': 'Modena Engineered Wood TV Entertainment Console Unit',
            'category': cat_living,
            'subcategory': 'TV Unit',
            'appliance_type': 'TV Unit',
            'brand': 'ApplineX Living',
            'model_number': 'APX-TVU-01',
            'monthly_price': 249.00,
            'security_deposit': 500.00,
            'capacity': 'Fits up to 65" TV',
            'energy_rating': 'Engineered Teak',
            'dimensions': '140 x 40 x 48 cm',
            'description': 'Modern floor-standing media console with dual wire-cutout backings, 2 open entertainment shelves, and 2 soft-close storage cabinets.',
            'image_url': 'https://images.unsplash.com/photo-1595428774223-ef52624120d2?w=800&auto=format&fit=crop&q=80',
            'features': ['Supports up to 65-inch Smart TVs', 'Dual cable management pass-throughs', 'Twin soft-closing storage cabinets', 'Scratch and water resistant walnut finish']
        },
        {
            'appliance_code': 'FURN-SOF-005',
            'name': 'Hudson 5-Seater Sectional Fabric Sofa Set (3 + 2)',
            'category': cat_living,
            'subcategory': '5-Seater Sofa',
            'appliance_type': '5-Seater Sofa',
            'brand': 'ApplineX Comfort',
            'model_number': 'APX-SOF-5S-01',
            'monthly_price': 1249.00,
            'security_deposit': 2000.00,
            'capacity': '5 Persons Seating',
            'energy_rating': 'Premium Chenille Fabric',
            'dimensions': '3-Seater: 190x85cm, 2-Seater: 140x85cm',
            'description': 'Luxurious 5-seater living room combination (3-seater couch + matching 2-seater loveseat) featuring high-density 32D foam and stain-resistant fabric.',
            'image_url': 'https://images.unsplash.com/photo-1555041469-a586c61ea9bc?w=800&auto=format&fit=crop&q=80',
            'features': ['5 comfortable deep-seating slots', 'Anti-sag S-spring foundation', '32D high resilience reflex foam', 'Includes 4 matching lumbar cushions']
        },
        {
            'appliance_code': 'FURN-SOF-006',
            'name': 'Prestige 6-Seater Royal L-Shaped Modular Corner Sofa Set',
            'category': cat_living,
            'subcategory': '6-Seater Sofa',
            'appliance_type': '6-Seater Sofa',
            'brand': 'ApplineX Luxury',
            'model_number': 'APX-SOF-6S-01',
            'monthly_price': 1499.00,
            'security_deposit': 2500.00,
            'capacity': '6 Persons Seating',
            'energy_rating': 'Velvet Touch Fabric',
            'dimensions': '280 x 180 x 85 cm',
            'description': 'Grand 6-seater corner sectional sofa with chaise lounge. Perfect for large families, luxury villas, and entertainment rooms.',
            'image_url': 'https://images.unsplash.com/photo-1493663284031-b7e3aefcae8e?w=800&auto=format&fit=crop&q=80',
            'features': ['Spacious 6-person modular design', 'Reversible left or right chaise lounge', 'Solid pinewood frame structure', 'Plush feather-touch fiberfill backing']
        },
        {
            'appliance_code': 'KITCH-RCK-001',
            'name': '4-Tier Multipurpose Metal Kitchen Storage & Microwave Rack',
            'category': cat_kitchen,
            'subcategory': 'Kitchen Storage Rack',
            'appliance_type': 'Storage Rack',
            'brand': 'ApplineX Smart',
            'model_number': 'APX-KTC-RCK-01',
            'monthly_price': 149.00,
            'security_deposit': 400.00,
            'capacity': 'Holds up to 60 kg',
            'energy_rating': 'Rust-Proof Steel',
            'dimensions': '120 x 60 x 40 cm',
            'description': 'Heavy-duty 4-shelf kitchen storage baker rack. Fits microwave oven, spice jars, air fryer, mixer grinder, and kitchen supplies.',
            'image_url': 'https://images.unsplash.com/photo-1588854337236-6889d631faa8?w=800&auto=format&fit=crop&q=80',
            'features': ['Heavy-duty microwave shelf', 'Includes 6 side hanging S-hooks', 'Adjustable anti-scratch leveling feet', 'Rust-proof powder coated carbon steel']
        },
        {
            'appliance_code': 'UTIL-DRY-001',
            'name': 'Stainless Steel Foldable Heavy-Duty Clothes Drying Stand',
            'category': cat_irons,
            'subcategory': 'Clothes Drying Stand',
            'appliance_type': 'Drying Stand',
            'brand': 'ApplineX Home',
            'model_number': 'APX-DRY-STD-01',
            'monthly_price': 99.00,
            'security_deposit': 300.00,
            'capacity': '55 ft Drying Line / 25 kg Load',
            'energy_rating': 'SS 202 Stainless Steel',
            'dimensions': '150 x 60 x 100 cm',
            'description': 'Double-deck folding clothes drying rack with shoe holders, sock clips, and windproof lock mechanisms.',
            'image_url': 'https://images.unsplash.com/photo-1582735689369-4fe89db7114c?w=800&auto=format&fit=crop&q=80',
            'features': ['Foldable space-saving design', '55 feet of effective drying line', '100% rust-proof stainless steel rods', 'Built-in multi-hanger wings']
        },
        {
            'appliance_code': 'PWR-INV-001',
            'name': 'Luminous Zelio 1100 Sine Wave Inverter + 150Ah Battery Combo',
            'category': cat_inverter,
            'subcategory': 'Inverter',
            'appliance_type': 'Home Inverter',
            'brand': 'Luminous',
            'model_number': 'LUM-ZELIO-1100',
            'monthly_price': 799.00,
            'security_deposit': 1500.00,
            'capacity': '900VA / 12V + 150Ah Tall Tubular',
            'energy_rating': 'Pure Sine Wave Smart Grid',
            'dimensions': 'Inverter: 30x27x12 cm, Battery: 50x19x41 cm',
            'description': 'Intelligent pure sine wave home UPS with digital display showing backup time in hours. Powers 3 fans, 4 LED lights, and 1 TV during blackouts.',
            'image_url': 'https://images.unsplash.com/photo-1558441719-8b489c63f7d1?w=800&auto=format&fit=crop&q=80',
            'features': ['Intuitive digital LCD remaining-runtime display', 'Zero hum noise on home appliances', '150Ah heavy duty tall tubular battery', 'Includes heavy-duty trolley and free installation']
        }
    ]

    for p in items:
        app_obj, created = Appliance.objects.get_or_create(
            appliance_code=p['appliance_code'],
            defaults=p
        )
        if not created:
            for k, v in p.items():
                setattr(app_obj, k, v)
            app_obj.save()
            
        curr_units = app_obj.units.count()
        if curr_units < 5:
            for uidx in range(curr_units + 1, 6):
                ApplianceUnit.objects.create(
                    appliance=app_obj,
                    serial_number=f"{p['appliance_code']}-SN{uidx:03d}",
                    status='available',
                    condition='brand_new',
                    city='Bangalore',
                    warehouse_location='BLR-CENTRAL-WH'
                )
        print(f"  [Appliance] {app_obj.name} ({app_obj.brand}) - Rs.{app_obj.monthly_price}/mo - Units: {app_obj.units.filter(status='available').count()}")

    print("[SUCCESS] All additional room-wise appliances and furniture seeded successfully!")

if __name__ == '__main__':
    seed_additional_essentials()

