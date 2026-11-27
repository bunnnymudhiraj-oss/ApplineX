from rest_framework import serializers
from .models import Category, Appliance

class CategorySerializer(serializers.ModelSerializer):
    appliances_count = serializers.SerializerMethodField()
    image_url = serializers.SerializerMethodField()

    class Meta:
        model = Category
        fields = ['id', 'name', 'slug', 'icon_name', 'description', 'image', 'image_url', 'appliances_count']

    def get_appliances_count(self, obj):
        return obj.appliances.count()

    def get_image_url(self, obj):
        if obj.image:
            request = self.context.get('request')
            if request:
                return request.build_absolute_uri(obj.image.url)
            return obj.image.url
        return obj.image_url or ''

class ApplianceSerializer(serializers.ModelSerializer):
    category_name = serializers.CharField(source='category.name', read_only=True)
    category_slug = serializers.CharField(source='category.slug', read_only=True)
    image_url = serializers.SerializerMethodField()
    available_units_count = serializers.IntegerField(read_only=True)
    total_units_count = serializers.SerializerMethodField()
    warehouse_stock = serializers.SerializerMethodField()

    class Meta:
        model = Appliance
        fields = [
            'id', 'appliance_code', 'name', 'category', 'category_name', 'category_slug',
            'subcategory', 'appliance_type', 'brand', 'model_number',
            'monthly_price', 'security_deposit', 'status', 'rating', 'reviews_count',
            'featured', 'image', 'image_url', 'gallery_images', 'capacity', 'energy_rating',
            'dimensions', 'power_consumption', 'warranty_period', 'features',
            'specifications', 'description', 'created_at', 'updated_at',
            'available_units_count', 'total_units_count', 'warehouse_stock'
        ]

    def get_total_units_count(self, obj):
        return obj.units.count()

    def get_warehouse_stock(self, obj):
        from django.db.models import Count, Q
        breakdown = obj.units.values('city', 'warehouse_location').annotate(
            total=Count('id'),
            available=Count('id', filter=Q(status='available')),
            rented=Count('id', filter=Q(status='rented')),
            maintenance=Count('id', filter=Q(status='maintenance'))
        ).order_by('city', 'warehouse_location')
        return list(breakdown)

    def get_image_url(self, obj):
        if obj.image:
            request = self.context.get('request')
            if request:
                return request.build_absolute_uri(obj.image.url)
            return obj.image.url
        return obj.image_url or ''

class ApplianceCreateUpdateSerializer(serializers.ModelSerializer):
    class Meta:
        model = Appliance
        fields = '__all__'

