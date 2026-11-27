import os
import csv
import random
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent.parent

CATEGORIES = [
    {
        'category': 'Air Conditioners',
        'slug': 'air-conditioners',
        'products': [('1.5 Ton Split Inverter AC', 'Daikin', 25), ('1.0 Ton 5-Star Split AC', 'Voltas', 20), ('2.0 Ton Smart Inverter AC', 'LG', 15)],
        'season_pattern': {3: 1.45, 4: 1.85, 5: 1.95, 6: 1.70, 7: 1.15, 8: 0.95, 9: 0.85, 10: 0.70, 11: 0.50, 12: 0.45, 1: 0.50, 2: 0.75},
        'base_velocity': 0.65
    },
    {
        'category': 'Air Coolers',
        'slug': 'air-coolers',
        'products': [('55L Desert Tower Air Cooler', 'Symphony', 20), ('70L Heavy Duty Desert Cooler', 'Bajaj', 15)],
        'season_pattern': {3: 1.50, 4: 1.90, 5: 2.00, 6: 1.50, 7: 0.80, 8: 0.60, 9: 0.50, 10: 0.40, 11: 0.35, 12: 0.35, 1: 0.40, 2: 0.80},
        'base_velocity': 0.60
    },
    {
        'category': 'Refrigerators & Freezers',
        'slug': 'refrigerators',
        'products': [('253L Double Door Inverter Refrigerator', 'Samsung', 25), ('190L Single Door Refrigerator', 'Whirlpool', 20), ('340L Frost Free Refrigerator', 'LG', 15)],
        'season_pattern': {3: 1.30, 4: 1.45, 5: 1.50, 6: 1.35, 7: 1.10, 8: 1.00, 9: 1.05, 10: 1.10, 11: 0.95, 12: 0.90, 1: 0.95, 2: 1.10},
        'base_velocity': 0.72
    },
    {
        'category': 'Washing Machines & Dryers',
        'slug': 'washing-machines',
        'products': [('7kg Smart Inverter Front Load', 'LG', 22), ('6.5kg Top Load Fully Automatic', 'Samsung', 25), ('8kg Heat Pump Dryer', 'Bosch', 12)],
        'season_pattern': {6: 1.35, 7: 1.50, 8: 1.45, 9: 1.30, 10: 1.15, 11: 1.05, 12: 1.00, 1: 1.00, 2: 1.00, 3: 1.05, 4: 1.10, 5: 1.15},
        'base_velocity': 0.70
    },
    {
        'category': 'Water Purifiers & Dispensers',
        'slug': 'ro-dispensers',
        'products': [('Mineral RO+UV+UF Water Purifier', 'Kent', 20), ('Active Copper RO Purifier', 'Aquaguard', 18)],
        'season_pattern': {1: 1.0, 2: 1.05, 3: 1.15, 4: 1.25, 5: 1.30, 6: 1.40, 7: 1.45, 8: 1.35, 9: 1.20, 10: 1.10, 11: 1.0, 12: 0.95},
        'base_velocity': 0.68
    },
    {
        'category': 'Televisions & Smart TVs',
        'slug': 'smart-tvs',
        'products': [('43-inch 4K Google Smart TV', 'Sony', 20), ('55-inch QLED 4K Smart TV', 'Samsung', 16), ('32-inch HD LED TV', 'OnePlus', 18)],
        'season_pattern': {10: 1.55, 11: 1.60, 12: 1.40, 1: 1.20, 2: 1.05, 3: 1.10, 4: 1.30, 5: 1.35, 6: 1.10, 7: 1.05, 8: 1.10, 9: 1.25},
        'base_velocity': 0.75
    },
    {
        'category': 'Microwave & Convection Ovens',
        'slug': 'microwaves-ovens',
        'products': [('28L Convection Microwave Oven', 'IFB', 16), ('23L Solo Microwave Oven', 'Panasonic', 14)],
        'season_pattern': {10: 1.40, 11: 1.45, 12: 1.35, 1: 1.25, 2: 1.10, 3: 1.05, 4: 1.00, 5: 1.00, 6: 1.05, 7: 1.10, 8: 1.10, 9: 1.20},
        'base_velocity': 0.62
    },
    {
        'category': 'Air Purifiers',
        'slug': 'air-purifiers',
        'products': [('True HEPA H13 Air Purifier', 'Dyson', 14), ('Compact Room HEPA Purifier', 'Levoit', 16)],
        'season_pattern': {10: 1.60, 11: 1.85, 12: 1.75, 1: 1.60, 2: 1.25, 3: 1.00, 4: 0.90, 5: 0.85, 6: 0.80, 7: 0.80, 8: 0.85, 9: 1.00},
        'base_velocity': 0.58
    },
    {
        'category': 'Dishwashers',
        'slug': 'dishwashers',
        'products': [('14 Place Setting Free-Standing Dishwasher', 'Bosch', 12), ('13 Place Setting Dishwasher', 'Godrej', 10)],
        'season_pattern': {10: 1.35, 11: 1.40, 12: 1.25, 1: 1.15, 2: 1.10, 3: 1.05, 4: 1.00, 5: 1.00, 6: 1.05, 7: 1.10, 8: 1.15, 9: 1.20},
        'base_velocity': 0.55
    },
    {
        'category': 'Kitchen Small Appliances',
        'slug': 'small-kitchen',
        'products': [('Digital Air Fryer 5.5L', 'Philips', 18), ('Induction Cooktop 2100W', 'Prestige', 22)],
        'season_pattern': {10: 1.30, 11: 1.35, 12: 1.25, 1: 1.15, 2: 1.05, 3: 1.00, 4: 1.05, 5: 1.10, 6: 1.10, 7: 1.15, 8: 1.15, 9: 1.20},
        'base_velocity': 0.64
    }
]

CUSTOMER_SEGMENTS = ['Working Professionals', 'Families', 'Students', 'PG Residents']

def get_season_name(month):
    if month in [3, 4, 5, 6]:
        return 'Summer'
    elif month in [7, 8, 9]:
        return 'Monsoon'
    elif month in [10, 11]:
        return 'Transition'
    else:
        return 'Winter'

def generate_multiyear_csv():
    random.seed(42)
    output_path = BASE_DIR / 'data' / 'fleet_demand_observations.csv'
    output_path.parent.mkdir(parents=True, exist_ok=True)

    rows = []
    # 36 months: 2024-01 to 2026-12
    years = [2024, 2025, 2026]
    app_counter = 1

    for cat_data in CATEGORIES:
        category = cat_data['category']
        products = cat_data['products']
        season_pattern = cat_data['season_pattern']
        base_vel = cat_data['base_velocity']

        for prod_name, brand, base_available in products:
            app_id = f"APP{app_counter:04d}"
            app_counter += 1

            for year in years:
                # Annual growth multiplier: 2024: 0.85, 2025: 1.0, 2026: 1.18
                annual_growth = 0.85 if year == 2024 else (1.00 if year == 2025 else 1.18)
                available_units = int(round(base_available * annual_growth))

                for month in range(1, 13):
                    date_str = f"{year}-{month:02d}-01"
                    s_name = get_season_name(month)
                    seasonal_mult = season_pattern.get(month, 1.0)
                    
                    # Add empirical random jitter (simulating real market fluctuations)
                    jitter = random.uniform(0.92, 1.08)
                    target_velocity = min(0.98, max(0.20, base_vel * seasonal_mult * annual_growth * jitter * 0.95))
                    
                    rented_units = int(round(available_units * target_velocity))
                    rented_units = max(2, min(available_units - 1, rented_units))
                    utilization_rate = round((rented_units / available_units) * 100, 2)
                    leasing_velocity = round(rented_units / available_units, 3)

                    # Average duration in months
                    duration_months = round(random.uniform(4.0, 7.5), 1)
                    segment = random.choice(CUSTOMER_SEGMENTS)

                    rows.append({
                        'date': date_str,
                        'appliance_id': app_id,
                        'category': category,
                        'product_name': prod_name,
                        'brand': brand,
                        'available_units': available_units,
                        'rented_units': rented_units,
                        'utilization_rate': utilization_rate,
                        'rental_duration_months': duration_months,
                        'customer_segment': segment,
                        'leasing_velocity': leasing_velocity,
                        'season': s_name,
                        'city': 'Hyderabad'
                    })

    # Write to CSV
    fieldnames = [
        'date', 'appliance_id', 'category', 'product_name', 'brand',
        'available_units', 'rented_units', 'utilization_rate',
        'rental_duration_months', 'customer_segment', 'leasing_velocity',
        'season', 'city'
    ]

    with open(output_path, mode='w', newline='', encoding='utf-8') as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(rows)

    print(f"Generated {len(rows)} multi-year observation records (2024-2026 across {len(CATEGORIES)} categories) at {output_path}")

if __name__ == '__main__':
    generate_multiyear_csv()

