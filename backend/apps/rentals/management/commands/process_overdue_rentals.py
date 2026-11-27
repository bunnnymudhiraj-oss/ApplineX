from django.core.management.base import BaseCommand
from apps.rentals.recovery_service import process_all_overdue_rentals

class Command(BaseCommand):
    help = 'Processes all active rentals, checks overdue invoices, applies late fees after grace period, and dispatches reminders.'

    def handle(self, *args, **options):
        self.stdout.write(self.style.NOTICE('Starting overdue rental payment & reminder processing...'))
        results = process_all_overdue_rentals()
        self.stdout.write(self.style.SUCCESS(
            f"Successfully processed rentals:\n"
            f"- Active Rentals Checked: {results['active_rentals_checked']}\n"
            f"- Invoices Synced: {results['invoices_synced']}\n"
            f"- Late Fees Applied: {results['late_fees_applied']} (Total: INR {results['total_late_fees_amount']})\n"
            f"- Reminders Dispatched: {results['reminders_dispatched']}\n"
            f"- Escalations Raised: {results['escalations_raised']}"
        ))
