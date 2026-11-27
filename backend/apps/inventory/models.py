from django.db import models
from django.conf import settings
from apps.appliances.models import Appliance, Warehouse

class Stock(models.Model):
    """Aggregated stock quantities for each appliance per warehouse."""
    appliance = models.ForeignKey(Appliance, on_delete=models.CASCADE, related_name='stock_entries')
    warehouse = models.ForeignKey(Warehouse, on_delete=models.CASCADE, related_name='stock_entries')
    initial_stock = models.PositiveIntegerField(default=0)
    available_stock = models.PositiveIntegerField(default=0)
    reserved_stock = models.PositiveIntegerField(default=0)
    rented_stock = models.PositiveIntegerField(default=0)
    damaged_stock = models.PositiveIntegerField(default=0)
    maintenance_stock = models.PositiveIntegerField(default=0)
    updated_at = models.DateTimeField(auto_now=True)
    updated_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name='stock_updates')

    class Meta:
        unique_together = ('appliance', 'warehouse')
        ordering = ['appliance', 'warehouse']
        verbose_name = 'Stock'
        verbose_name_plural = 'Stock Entries'

    def __str__(self):
        return f"{self.appliance.name} @ {self.warehouse.code}: {self.available_stock} available"

class StockTransaction(models.Model):
    """Record of any stock adjustment (addition, removal, damage, etc.)."""
    TRANSACTION_TYPE_CHOICES = (
        ('adjustment', 'Manual Adjustment'),
        ('receipt', 'Stock Receipt'),
        ('damage', 'Damage Report'),
        ('maintenance', 'Maintenance Update'),
        ('transfer', 'Warehouse Transfer'),
    )
    stock = models.ForeignKey(Stock, on_delete=models.CASCADE, related_name='transactions')
    transaction_type = models.CharField(max_length=20, choices=TRANSACTION_TYPE_CHOICES)
    quantity_change = models.IntegerField(help_text='Positive for addition, negative for subtraction')
    note = models.TextField(blank=True, default='')
    performed_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name='stock_transactions')
    performed_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-performed_at']
        verbose_name = 'Stock Transaction'
        verbose_name_plural = 'Stock Transactions'

    def __str__(self):
        sign = '+' if self.quantity_change >= 0 else ''
        return f"{self.stock.appliance.name} {sign}{self.quantity_change} ({self.transaction_type})"

