from django.db import models
from django.conf import settings

class Notification(models.Model):
    """Customer notifications for various events (rental, payment, service, etc.)."""

    NOTIF_TYPE_CHOICES = (
        ('rental_confirmation', 'Rental Confirmation'),
        ('payment_confirmation', 'Payment Confirmation'),
        ('payment_reminder', 'Payment Reminder'),
        ('late_payment', 'Late Payment Reminder'),
        ('service_appointment', 'Service Appointment'),
        ('technician_update', 'Technician Update'),
        ('return_reminder', 'Return Reminder'),
        ('general', 'General'),
    )

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='notifications')
    notif_type = models.CharField(max_length=30, choices=NOTIF_TYPE_CHOICES)
    title = models.CharField(max_length=200)
    message = models.TextField()
    is_read = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    read_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ['-created_at']
        verbose_name = 'Notification'
        verbose_name_plural = 'Notifications'

    def __str__(self):
        return f"{self.user.email} - {self.get_notif_type_display()} - {'Read' if self.is_read else 'Unread'}"

