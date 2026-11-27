import os
import django
import random
import datetime

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'applinex.settings')
django.setup()

from django.contrib.auth import get_user_model
from apps.appliances.models import Appliance, ApplianceUnit, Category
from apps.rentals.models import Rental, MonthlyInvoice
from apps.payments.models import Payment
from django.utils import timezone

User = get_user_model()

def seed_monthly_data():
    print("[INFO] Seeding customer accounts and 7-month rental bookings...")

    customers_data = [
        {'email': 'customer@applinex.com', 'username': 'johndoe', 'first_name': 'John', 'last_name': 'Doe', 'city': 'Bangalore', 'phone': '+91 98765 43210', 'address': 'Flat 402, Silicon Heights, Indiranagar'},
        {'email': 'priya.s@applinex.com', 'username': 'priyas', 'first_name': 'Priya', 'last_name': 'Sharma', 'city': 'Bangalore', 'phone': '+91 98111 22334', 'address': 'Plot 12, Green Park Avenue, Koramangala'},
        {'email': 'amit.patel@gmail.com', 'username': 'amitp', 'first_name': 'Amit', 'last_name': 'Patel', 'city': 'Hyderabad', 'phone': '+91 98450 11223', 'address': 'House 88, Road No. 36, Jubilee Hills'},
        {'email': 'sneha.reddy@gmail.com', 'username': 'snehareddy', 'first_name': 'Sneha', 'last_name': 'Reddy', 'city': 'Hyderabad', 'phone': '+91 97000 55443', 'address': 'Tower B-901, My Home Bhooja, Hitec City'},
        {'email': 'vikram.singh@gmail.com', 'username': 'vikrams', 'first_name': 'Vikram', 'last_name': 'Singh', 'city': 'Mumbai', 'phone': '+91 98200 66778', 'address': '14A Sea View Apartments, Bandra West'},
        {'email': 'anita.nair@gmail.com', 'username': 'anitan', 'first_name': 'Anita', 'last_name': 'Nair', 'city': 'Bangalore', 'phone': '+91 99000 88991', 'address': 'Villa 45, Palm Meadows, Whitefield'},
        {'email': 'rajesh.varma@gmail.com', 'username': 'rajeshv', 'first_name': 'Rajesh', 'last_name': 'Varma', 'city': 'Pune', 'phone': '+91 98660 33445', 'address': 'B-302 Marvel Zephyr, Kharadi'},
        {'email': 'kavita.rao@gmail.com', 'username': 'kavitar', 'first_name': 'Kavita', 'last_name': 'Rao', 'city': 'Bangalore', 'phone': '+91 97400 22110', 'address': 'Flat 101, Prestige Lakeside, Varthur'},
        {'email': 'rohan.gupta@gmail.com', 'username': 'rohang', 'first_name': 'Rohan', 'last_name': 'Gupta', 'city': 'Delhi', 'phone': '+91 98100 44556', 'address': 'D-42 Hauz Khas Enclave'},
        {'email': 'deepa.menon@gmail.com', 'username': 'deepam', 'first_name': 'Deepa', 'last_name': 'Menon', 'city': 'Chennai', 'phone': '+91 98400 99887', 'address': 'Plot 7, Besant Nagar Beach Road'},
    ]

    users = []
    for c_info in customers_data:
        u, created = User.objects.get_or_create(
            email=c_info['email'],
            defaults={
                'username': c_info['username'],
                'first_name': c_info['first_name'],
                'last_name': c_info['last_name'],
                'role': 'customer',
                'phone': c_info['phone'],
                'address': c_info['address'],
                'city': c_info['city'],
                'kyc_status': 'verified',
            }
        )
        if created:
            u.set_password('Customer@123')
            u.save()
        users.append(u)

    appliances = list(Appliance.objects.all())
    if not appliances:
        print("[ERROR] No appliances found!")
        return

    # Configuration for each month: (year, month, count, active_status)
    month_plan = [
        (2026, 4, 26, 'April Surge - AC & Fridge Season Open'),
        (2026, 5, 22, 'May High Demand - Summer Essentials'),
        (2026, 6, 18, 'June Pre-Monsoon Appliance Package'),
        (2026, 7, 29, 'July Peak Living - High Volume Month'),
        (2026, 8, 8,  'August Monsoon Routine Leases'),
        (2026, 9, 15, 'September Festive Home Setup'),
        (2026, 10, 8, 'October Current Active Leases'),
    ]

    rental_counter = 1000
    payment_counter = 1000

    for year, month, target_count, label in month_plan:
        print(f"[INFO] Generating {target_count} real bookings for {year}-{month:02d} ({label})...")
        for i in range(target_count):
            rental_counter += 1
            payment_counter += 1
            customer = random.choice(users)
            appliance = random.choice(appliances)
            
            # Day of month
            day = min(28, 1 + (i * 2) % 27)
            booking_date = datetime.date(year, month, day)
            duration_months = random.choice([3, 6, 12])
            end_date = booking_date + datetime.timedelta(days=duration_months * 30)

            # Determine rental status based on month
            if month in [4, 5, 6]:
                # older months: completed or active
                rental_status = 'completed' if i % 3 != 0 else 'active'
            elif month == 7:
                # July peak: mostly active or completed
                rental_status = 'active' if i % 2 == 0 else 'completed'
            else:
                rental_status = 'active' if i % 4 != 0 else 'completed'

            monthly_rate = float(appliance.monthly_price)
            discount = 10.0 if duration_months >= 6 else 0.0
            effective_rate = round(monthly_rate * (1 - discount / 100), 2)
            subtotal = effective_rate * duration_months
            deposit = 1000.00
            total_amount = subtotal + deposit
            upfront_paid = effective_rate + deposit

            rental_id = f"RN-{year}-{rental_counter:05d}"
            
            # Find or create unit
            assigned_unit = appliance.units.filter(status='available').first()
            if not assigned_unit:
                assigned_unit = ApplianceUnit.objects.create(
                    appliance=appliance,
                    serial_number=f"SN-{appliance.brand[:3].upper()}-{random.randint(100000, 999999)}",
                    status='rented' if rental_status == 'active' else 'available',
                    city=customer.city or 'Bangalore',
                    warehouse_location='Regional Hub'
                )
            else:
                assigned_unit.status = 'rented' if rental_status == 'active' else 'available'
                assigned_unit.save(update_fields=['status'])

            created_timestamp = datetime.datetime(year, month, day, random.randint(9, 19), random.randint(10, 55))

            rental, _ = Rental.objects.update_or_create(
                rental_id=rental_id,
                defaults={
                    'customer': customer,
                    'appliance': appliance,
                    'assigned_unit': assigned_unit,
                    'duration_months': duration_months,
                    'start_date': booking_date,
                    'end_date': end_date,
                    'monthly_rate': effective_rate,
                    'discount_percent': discount,
                    'first_month_rent': effective_rate,
                    'security_deposit': deposit,
                    'delivery_fee': 0.00,
                    'damage_protection_opt_in': True,
                    'damage_protection_fee': 99.00,
                    'upfront_total_paid': upfront_paid,
                    'subtotal': subtotal,
                    'total_amount': total_amount,
                    'delivery_address': customer.address or 'Standard Indiranagar Address',
                    'delivery_phone': customer.phone or '+91 9876543210',
                    'delivery_city': customer.city or 'Bangalore',
                    'delivery_pincode': '560038',
                    'status': rental_status,
                    'timeline_events': [
                        {
                            'status': 'Booking Requested',
                            'timestamp': created_timestamp.strftime('%d %b %Y, %I:%M %p'),
                            'description': f'Booked by {customer.get_full_name()} for {duration_months} Month(s).'
                        },
                        {
                            'status': 'Payment Completed',
                            'timestamp': created_timestamp.strftime('%d %b %Y, %I:%M %p'),
                            'description': f'Initial payment of ₹{upfront_paid} confirmed.'
                        },
                        {
                            'status': 'Active & Delivered' if rental_status == 'active' else 'Lease Completed',
                            'timestamp': (created_timestamp + datetime.timedelta(days=2)).strftime('%d %b %Y, %I:%M %p'),
                            'description': 'QC verified and unit delivered to customer address.'
                        }
                    ]
                }
            )

            # Set exact created_at timestamp
            Rental.objects.filter(pk=rental.pk).update(created_at=created_timestamp)

            # Monthly Invoices
            for m in range(1, duration_months + 1):
                inv_due = booking_date + datetime.timedelta(days=(m-1)*30)
                inv_status = 'paid' if (m == 1 or (rental_status == 'completed' and m <= duration_months)) else ('paid' if (rental_status == 'active' and m <= (month - 3)) else 'unpaid')
                if rental_status == 'completed' and m > duration_months:
                    inv_status = 'cancelled'

                MonthlyInvoice.objects.update_or_create(
                    invoice_number=f"INV-{rental.rental_id}-M{m:02d}",
                    defaults={
                        'rental': rental,
                        'billing_month_number': m,
                        'billing_cycle_start': inv_due,
                        'billing_cycle_end': inv_due + datetime.timedelta(days=30),
                        'due_date': inv_due,
                        'rent_amount': effective_rate,
                        'damage_protection_amount': 99.00,
                        'tax_amount': round(effective_rate * 0.18, 2),
                        'total_due': effective_rate if m > 1 else upfront_paid,
                        'status': inv_status,
                        'paid_at': created_timestamp if inv_status == 'paid' else None,
                        'transaction_reference': f"TXN-{year}-{random.randint(100000, 999999)}" if inv_status == 'paid' else ''
                    }
                )

            pmt, _ = Payment.objects.update_or_create(
                payment_id=f"PMT-{year}-{payment_counter:05d}",
                defaults={
                    'rental': rental,
                    'customer': customer,
                    'amount': upfront_paid,
                    'payment_method': random.choice(['upi', 'card', 'netbanking']),
                    'status': 'successful',
                    'transaction_reference': f"TXN-APX-{year}-{payment_counter}",
                }
            )
            Payment.objects.filter(pk=pmt.pk).update(payment_date=created_timestamp)

    print("[SUCCESS] All 7 months of real customer bookings & payments successfully seeded into database!")

if __name__ == '__main__':
    seed_monthly_data()
