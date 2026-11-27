from django.core.management.base import BaseCommand
from django.contrib.auth import get_user_model
from django.contrib.sessions.models import Session
import random

User = get_user_model()

class Command(BaseCommand):
    help = 'Anonymizes customer database records, flushes session stores, and prepares sanitized demo data.'

    def handle(self, *args, **options):
        self.stdout.write(self.style.NOTICE("=================================================="))
        self.stdout.write(self.style.NOTICE(" [APPLINEX PRIVACY SANITIZER] Anonymizing DB Data"))
        self.stdout.write(self.style.NOTICE("=================================================="))

        # 1. Flush active Django session records
        session_count = Session.objects.count()
        Session.objects.all().delete()
        self.stdout.write(self.style.SUCCESS(f"1. Cleared {session_count} active web sessions from database."))

        # 2. Anonymize user records
        users = User.objects.all()
        anonymized_count = 0

        demo_names = [
            ("Aarav", "Sharma"), ("Priya", "Patel"), ("Rahul", "Verma"),
            ("Sneha", "Reddy"), ("Vikram", "Iyer"), ("Ananya", "Nair"),
            ("Rohan", "Mehta"), ("Kavya", "Deshmukh"), ("Aditya", "Joshi"),
            ("Pooja", "Gupta"), ("Karthik", "Rao"), ("Meera", "Menon")
        ]

        for i, user in enumerate(users):
            if user.role == 'admin':
                user.set_password('Admin@123')
                user.save()
                continue
            elif user.role == 'support':
                user.set_password('Support@123')
                user.save()
                continue
            elif user.role == 'technician':
                user.set_password('Technician@123')
                user.save()
                continue

            # Anonymize Customer
            first, last = demo_names[i % len(demo_names)]
            user.first_name = first
            user.last_name = last
            clean_uname = (user.username or '').strip()
            if not clean_uname:
                clean_uname = f"demo_user_{user.id}"
                user.username = clean_uname
            candidate_email = f"{clean_uname.lower()}@applinex-demo.com"
            if User.objects.filter(email__iexact=candidate_email).exclude(pk=user.pk).exists():
                candidate_email = f"{clean_uname.lower()}_{user.id}@applinex-demo.com"
            user.email = candidate_email
            user.phone = f"+91 98{random.randint(10000000, 99999999)}"
            user.address = f"Flat #{101 + (i * 4)}, Sector {random.randint(1, 15)}, Hitec City, Hyderabad"
            if user.kyc_document_number:
                user.kyc_document_number = f"XXXX-XXXX-{random.randint(1000, 9999)}"
            user.set_password('Customer@123')
            user.save()
            anonymized_count += 1

        self.stdout.write(self.style.SUCCESS(f"2. Successfully anonymized {anonymized_count} customer accounts and KYC documents."))
        self.stdout.write(self.style.NOTICE("=================================================="))
        self.stdout.write(self.style.SUCCESS(" [SUCCESS] Database privacy sanitation completed!"))
        self.stdout.write(self.style.NOTICE("=================================================="))
