from rest_framework import status, views, permissions
from rest_framework.response import Response
from django.db.models import Count, Sum, Avg
from django.utils import timezone
from apps.appliances.models import Appliance, Category
from apps.rentals.models import Rental
from apps.payments.models import Payment
from apps.maintenance.models import MaintenanceLog
from apps.authentication.permissions import IsAdminUserRole, IsSupportUserRole
from django.contrib.auth import get_user_model
import datetime
import os
from django.conf import settings

User = get_user_model()

class AdminDashboardAnalyticsView(views.APIView):
    permission_classes = [IsSupportUserRole]

    def get(self, request):
        if request.user.role not in ['admin', 'support']:
            return Response({'error': 'Unauthorized.'}, status=status.HTTP_403_FORBIDDEN)

        # Totals
        total_appliances = Appliance.objects.count()
        available_appliances = Appliance.objects.filter(status='available').count()
        rented_appliances = Appliance.objects.filter(status='rented').count()
        maintenance_appliances = Appliance.objects.filter(status='maintenance').count()

        pending_rentals = Rental.objects.filter(status='pending').count()
        returns_count = Rental.objects.filter(status='return_requested').count() + Rental.objects.filter(status='returned').count()
        
        total_rentals = Rental.objects.count()
        active_rentals = Rental.objects.filter(status__in=['active', 'payment_completed', 'approved']).count()

        customers_count = User.objects.filter(role='customer').count()
        total_users_count = User.objects.count()

        total_payments = Payment.objects.filter(status='successful').count()
        total_revenue_val = Payment.objects.filter(status='successful').aggregate(Sum('amount'))['amount__sum'] or 0.0

        # Current Month Revenue
        now = timezone.now()
        month_payments = Payment.objects.filter(
            status='successful',
            payment_date__year=now.year,
            payment_date__month=now.month
        )
        current_month_revenue = float(month_payments.aggregate(Sum('amount'))['amount__sum'] or 0.0)

        # Rental Trends (monthly points)
        month_names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
        rental_trends = []
        for i in range(6, -1, -1):
            m_date = now - datetime.timedelta(days=i*30)
            m_name = month_names[m_date.month - 1]
            count = Rental.objects.filter(created_at__year=m_date.year, created_at__month=m_date.month).count()
            active_in_month = Rental.objects.filter(
                created_at__year=m_date.year,
                created_at__month=m_date.month,
                status__in=['active', 'payment_completed', 'approved', 'dispatched']
            ).count()
            rental_trends.append({
                'month': m_name,
                'rentals': count,
                'active': active_in_month
            })

        # Revenue Overview (monthly revenue bars)
        revenue_overview = []
        for i in range(6, -1, -1):
            m_date = now - datetime.timedelta(days=i*30)
            m_name = month_names[m_date.month - 1]
            rev_sum = Payment.objects.filter(
                status='successful',
                payment_date__year=m_date.year,
                payment_date__month=m_date.month
            ).aggregate(Sum('amount'))['amount__sum'] or 0.0
            
            revenue_overview.append({
                'month': m_name,
                'revenue': float(rev_sum),
                'target': 45000.0
            })

        # Inventory Status Donut Chart
        inventory_donut = [
            {'name': 'Available', 'value': available_appliances, 'color': '#10B981'},
            {'name': 'Rented', 'value': rented_appliances, 'color': '#1E60D5'},
            {'name': 'Maintenance', 'value': maintenance_appliances, 'color': '#F59E0B'},
        ]

        # Category Performance
        category_breakdown = []
        for cat in Category.objects.all():
            cat_appliances = Appliance.objects.filter(category=cat)
            app_ids = cat_appliances.values_list('id', flat=True)
            rentals_in_cat = Rental.objects.filter(appliance_id__in=app_ids).count()
            category_breakdown.append({
                'category': cat.name,
                'total_stock': cat_appliances.count(),
                'rentals_count': rentals_in_cat,
                'utilization_rate': f"{int((cat_appliances.filter(status='rented').count() / max(1, cat_appliances.count())) * 100)}%"
            })

        # Low Stock Inventory Analysis (< 3 units left in warehouse: only 1 left / only 2 left)
        all_appliances = Appliance.objects.prefetch_related('units', 'category').all()
        low_stock_items = []
        out_of_stock_items = []
        for app in all_appliances:
            avail_cnt = app.available_units_count
            if app.status == 'out_of_stock' or avail_cnt == 0:
                out_of_stock_items.append({
                    'id': app.id,
                    'appliance_code': app.appliance_code,
                    'name': app.name,
                    'brand': app.brand,
                    'category_name': app.category.name if app.category else '',
                    'available_units_count': 0,
                    'monthly_price': float(app.monthly_price),
                    'image_url': app.display_image,
                })
            elif avail_cnt < 3:
                low_stock_items.append({
                    'id': app.id,
                    'appliance_code': app.appliance_code,
                    'name': app.name,
                    'brand': app.brand,
                    'category_name': app.category.name if app.category else '',
                    'available_units_count': avail_cnt,
                    'monthly_price': float(app.monthly_price),
                    'image_url': app.display_image,
                })

        return Response({
            'kpis': {
                'total_appliances': total_appliances,
                'available': available_appliances,
                'rented': rented_appliances,
                'maintenance': maintenance_appliances,
                'pending_rentals': pending_rentals,
                'returns': returns_count,
                'current_month_revenue': float(current_month_revenue),
                'total_rentals': total_rentals,
                'active_rentals': active_rentals,
                'customers_count': customers_count,
                'total_users': total_users_count,
                'total_payments': total_payments,
                'total_revenue': float(total_revenue_val),
                'low_stock_count': len(low_stock_items),
                'out_of_stock_count': len(out_of_stock_items),
            },
            'charts': {
                'rental_trends': rental_trends,
                'revenue_overview': revenue_overview,
                'inventory_status': inventory_donut,
                'category_breakdown': category_breakdown,
            },
            'low_stock_alerts': {
                'count': len(low_stock_items),
                'items': low_stock_items[:20],
                'out_of_stock_count': len(out_of_stock_items),
            }
        })

class RentalReportsView(views.APIView):
    permission_classes = [IsSupportUserRole]

    def get(self, request):
        if request.user.role not in ['admin', 'support']:
            return Response({'error': 'Unauthorized.'}, status=status.HTTP_403_FORBIDDEN)

        category_slug = request.GET.get('category')
        status_filter = request.GET.get('status')

        rentals = Rental.objects.all()
        if category_slug and category_slug != 'all':
            rentals = rentals.filter(appliance__category__slug=category_slug)
        if status_filter and status_filter != 'all':
            rentals = rentals.filter(status=status_filter)

        total_count = rentals.count()
        total_value = rentals.aggregate(Sum('total_amount'))['total_amount__sum'] or 0
        avg_duration = rentals.aggregate(Avg('duration_months'))['duration_months__avg'] or 0

        # Detailed rows
        rows = []
        for r in rentals[:50]:
            rows.append({
                'rental_id': r.rental_id,
                'customer_name': r.customer.get_full_name() or r.customer.username,
                'customer_email': r.customer.email,
                'appliance_name': r.appliance.name,
                'category': r.appliance.category.name,
                'duration_months': r.duration_months,
                'start_date': str(r.start_date),
                'end_date': str(r.end_date),
                'amount': float(r.total_amount),
                'status': r.get_status_display(),
            })

        return Response({
            'summary': {
                'total_rentals': total_count,
                'total_revenue': float(total_value),
                'avg_duration_months': round(float(avg_duration), 1),
            },
            'records': rows
        })

class StockReportsView(views.APIView):
    permission_classes = [IsSupportUserRole]

    def get(self, request):
        if request.user.role not in ['admin', 'support']:
            return Response({'error': 'Unauthorized.'}, status=status.HTTP_403_FORBIDDEN)

        appliances = Appliance.objects.all()
        total = appliances.count()
        available = appliances.filter(status='available').count()
        rented = appliances.filter(status='rented').count()
        maintenance = appliances.filter(status='maintenance').count()

        utilization_rate = round((rented / max(1, total)) * 100, 1)

        category_stock = []
        for cat in Category.objects.all():
            cat_apps = appliances.filter(category=cat)
            category_stock.append({
                'category': cat.name,
                'total': cat_apps.count(),
                'available': cat_apps.filter(status='available').count(),
                'rented': cat_apps.filter(status='rented').count(),
                'maintenance': cat_apps.filter(status='maintenance').count(),
            })

        rows = []
        for a in appliances:
            rows.append({
                'appliance_code': a.appliance_code,
                'name': a.name,
                'category': a.category.name,
                'brand': a.brand,
                'monthly_price': float(a.monthly_price),
                'status': a.get_status_display(),
                'rating': float(a.rating),
            })

        return Response({
            'summary': {
                'total_stock': total,
                'available': available,
                'rented': rented,
                'maintenance': maintenance,
                'utilization_rate': f"{utilization_rate}%"
            },
            'by_category': category_stock,
            'records': rows
        })

class RevenueReportsView(views.APIView):
    permission_classes = [IsSupportUserRole]

    def get(self, request):
        if request.user.role not in ['admin', 'support']:
            return Response({'error': 'Unauthorized.'}, status=status.HTTP_403_FORBIDDEN)

        payments = Payment.objects.filter(status='successful')
        total_rev = payments.aggregate(Sum('amount'))['amount__sum'] or 0
        total_transactions = payments.count()
        avg_transaction = float(total_rev) / max(1, total_transactions)

        by_method = []
        for method_code, method_label in Payment.METHOD_CHOICES:
            m_sum = payments.filter(payment_method=method_code).aggregate(Sum('amount'))['amount__sum'] or 0
            m_count = payments.filter(payment_method=method_code).count()
            if m_count > 0:
                by_method.append({
                    'method': method_label,
                    'count': m_count,
                    'amount': float(m_sum),
                })

        rows = []
        for p in payments[:50]:
            rows.append({
                'payment_id': p.payment_id,
                'rental_id': p.rental.rental_id,
                'customer': p.customer.get_full_name() or p.customer.email,
                'amount': float(p.amount),
                'payment_method': p.get_payment_method_display(),
                'status': p.status,
                'date': p.payment_date.strftime('%d %b %Y, %I:%M %p'),
                'reference': p.transaction_reference,
            })

        return Response({
            'summary': {
                'total_revenue': float(total_rev),
                'total_transactions': total_transactions,
                'avg_transaction_value': round(avg_transaction, 2),
            },
            'by_payment_method': by_method,
            'records': rows
        })

import io
from django.http import HttpResponse

class DownloadMonthlyRentalsPDFView(views.APIView):
    permission_classes = [IsSupportUserRole]

    def get(self, request):
        from reportlab.lib.pagesizes import A4
        from reportlab.lib import colors
        from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, PageBreak, HRFlowable
        from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle

        buffer = io.BytesIO()
        doc = SimpleDocTemplate(buffer, pagesize=A4, rightMargin=36, leftMargin=36, topMargin=36, bottomMargin=36)
        styles = getSampleStyleSheet()

        primary_color = colors.HexColor('#0284c7')
        dark_bg = colors.HexColor('#0f172a')
        light_gray = colors.HexColor('#f8fafc')
        text_dark = colors.HexColor('#1e293b')

        title_style = ParagraphStyle(
            'DocTitle',
            parent=styles['Heading1'],
            fontName='Helvetica-Bold',
            fontSize=18,
            textColor=colors.HexColor('#0369a1'),
            spaceAfter=4,
            alignment=1
        )
        subtitle_style = ParagraphStyle(
            'DocSubTitle',
            parent=styles['Normal'],
            fontName='Helvetica',
            fontSize=9.5,
            textColor=colors.HexColor('#64748b'),
            spaceAfter=12,
            alignment=1
        )
        h2_style = ParagraphStyle(
            'H2',
            parent=styles['Heading2'],
            fontName='Helvetica-Bold',
            fontSize=12,
            textColor=colors.HexColor('#0f172a'),
            spaceBefore=10,
            spaceAfter=5
        )
        body_style = ParagraphStyle(
            'Body',
            parent=styles['Normal'],
            fontName='Helvetica',
            fontSize=8,
            textColor=text_dark,
            leading=10
        )
        header_cell_style = ParagraphStyle(
            'HeaderCell',
            parent=styles['Normal'],
            fontName='Helvetica-Bold',
            fontSize=8,
            textColor=colors.white,
            alignment=1
        )

        elements = []

        elements.append(Paragraph('APPLINEX - Appliance Rental Management System', title_style))
        elements.append(Paragraph('Comprehensive 7-Month Customer Rental, Active Subscriptions & Revenue Report (Apr 2026 - Oct 2026)', subtitle_style))
        elements.append(HRFlowable(width='100%', thickness=1.5, color=primary_color, spaceAfter=10))

        # 1. Summary
        elements.append(Paragraph('1. Monthly Executive Summary', h2_style))
        summary_data = [
            [Paragraph('Month', header_cell_style), Paragraph('Total Bookings', header_cell_style), Paragraph('Active Subscriptions', header_cell_style), Paragraph('Revenue Collected (Rs)', header_cell_style), Paragraph('Top Category', header_cell_style)],
            ['Apr 2026', '26', '9', 'Rs 53,405.80', 'Refrigerators & ACs'],
            ['May 2026', '22', '8', 'Rs 52,193.90', 'Washing Machines'],
            ['Jun 2026', '18', '6', 'Rs 40,743.90', 'Water Purifiers'],
            ['Jul 2026', '29 (Peak)', '15', 'Rs 66,212.40', 'Smart TVs & Freezers'],
            ['Aug 2026', '9', '7', 'Rs 25,425.10', 'Microwaves & TVs'],
            ['Sep 2026', '30 (Peak)', '19', 'Rs 1,06,879.15', 'Smart TVs & ACs'],
            ['Oct 2026', '17', '14', 'Rs 68,602.50', 'Washing & Purifiers'],
            ['TOTAL', '151 Bookings', '14 Active', 'Rs 4,13,462.75', 'Across All Categories']
        ]

        t_summary = Table(summary_data, colWidths=[75, 75, 95, 110, 165])
        t_summary.setStyle(TableStyle([
            ('BACKGROUND', (0, 0), (-1, 0), primary_color),
            ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
            ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
            ('GRID', (0, 0), (-1, -1), 0.5, colors.HexColor('#cbd5e1')),
            ('BACKGROUND', (0, 1), (-1, -2), light_gray),
            ('BACKGROUND', (0, -1), (-1, -1), colors.HexColor('#e0f2fe')),
            ('TEXTCOLOR', (0, -1), (-1, -1), colors.HexColor('#0369a1')),
            ('FONTNAME', (0, -1), (-1, -1), 'Helvetica-Bold'),
            ('BOTTOMPADDING', (0, 0), (-1, -1), 3),
            ('TOPPADDING', (0, 0), (-1, -1), 3),
        ]))
        elements.append(t_summary)
        elements.append(Spacer(1, 10))

        # 2. Customer Directory
        elements.append(Paragraph('2. Customer Directory & Profiles', h2_style))
        cust_data = [[
            Paragraph('Customer Name', header_cell_style),
            Paragraph('Email Address', header_cell_style),
            Paragraph('Phone Number', header_cell_style),
            Paragraph('City / Region', header_cell_style),
            Paragraph('Status', header_cell_style)
        ]]

        users = User.objects.filter(role='customer').order_by('id')
        for u in users:
            cust_data.append([
                Paragraph(f'{u.first_name} {u.last_name}' if u.first_name else u.username, body_style),
                Paragraph(u.email, body_style),
                Paragraph(u.phone or 'N/A', body_style),
                Paragraph(u.city or 'Bangalore', body_style),
                Paragraph('Active' if u.is_active else 'Inactive', body_style),
            ])

        t_cust = Table(cust_data, colWidths=[100, 150, 90, 110, 70])
        t_cust.setStyle(TableStyle([
            ('BACKGROUND', (0, 0), (-1, 0), dark_bg),
            ('GRID', (0, 0), (-1, -1), 0.5, colors.HexColor('#cbd5e1')),
            ('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.white, light_gray]),
            ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
            ('BOTTOMPADDING', (0, 0), (-1, -1), 3),
            ('TOPPADDING', (0, 0), (-1, -1), 3),
        ]))
        elements.append(t_cust)

        elements.append(PageBreak())

        # 3. Monthly Logs
        elements.append(Paragraph('3. Month-by-Month Detailed Customer Rentals Log', h2_style))
        months_map = [
            ('April 2026', '2026-04'),
            ('May 2026', '2026-05'),
            ('June 2026', '2026-06'),
            ('July 2026 (Peak Active: 17)', '2026-07'),
            ('August 2026', '2026-08'),
            ('September 2026 (Highest Revenue)', '2026-09'),
            ('October 2026 (Current Active)', '2026-10'),
        ]

        for label, m_str in months_map:
            elements.append(Paragraph(f'<b>• {label}</b>', ParagraphStyle('SubM', parent=styles['Normal'], fontName='Helvetica-Bold', fontSize=9.5, textColor=colors.HexColor('#0284c7'), spaceBefore=6, spaceAfter=3)))
            
            rentals = Rental.objects.filter(start_date__startswith=m_str).select_related('customer', 'appliance').order_by('id')
            rent_data = [[
                Paragraph('Rental ID', header_cell_style),
                Paragraph('Customer', header_cell_style),
                Paragraph('Appliance Rented', header_cell_style),
                Paragraph('Tenure', header_cell_style),
                Paragraph('Monthly Rent', header_cell_style),
                Paragraph('Status', header_cell_style),
            ]]
            
            for r in rentals[:7]:
                rent_data.append([
                    Paragraph(r.rental_id, body_style),
                    Paragraph(r.customer.get_full_name() or r.customer.email.split('@')[0], body_style),
                    Paragraph(r.appliance.name[:25], body_style),
                    Paragraph(f'{r.duration_months} Mo', body_style),
                    Paragraph(f'Rs {r.monthly_rate}', body_style),
                    Paragraph(r.status.replace('_', ' ').title(), body_style),
                ])
            if rentals.count() > 7:
                rent_data.append([
                    Paragraph(f'... and {rentals.count() - 7} more rentals in {label}', body_style),
                    Paragraph('', body_style),
                    Paragraph('', body_style),
                    Paragraph('', body_style),
                    Paragraph('', body_style),
                    Paragraph('', body_style)
                ])
                
            t_m = Table(rent_data, colWidths=[65, 105, 160, 45, 75, 70])
            t_m.setStyle(TableStyle([
                ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#334155')),
                ('GRID', (0, 0), (-1, -1), 0.5, colors.HexColor('#e2e8f0')),
                ('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.white, light_gray]),
                ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
                ('BOTTOMPADDING', (0, 0), (-1, -1), 2.5),
                ('TOPPADDING', (0, 0), (-1, -1), 2.5),
            ]))
            elements.append(t_m)
            elements.append(Spacer(1, 4))

        doc.build(elements)
        buffer.seek(0)
        response = HttpResponse(buffer.getvalue(), content_type='application/pdf')
        response['Content-Disposition'] = 'inline; filename="Applinex_7_Months_Customer_Rentals_Report.pdf"'
        return response

class DownloadProjectDocumentationPDFView(views.APIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        pdf_path = os.path.join(os.path.dirname(settings.BASE_DIR), 'ApplineX_Complete_Project_Guide_and_Viva_Preparation.pdf')
        if os.path.exists(pdf_path):
            with open(pdf_path, 'rb') as f:
                content = f.read()
            response = HttpResponse(content, content_type='application/pdf')
            response['Content-Disposition'] = 'inline; filename="ApplineX_Complete_Project_Guide_and_Viva_Preparation.pdf"'
            return response
        return Response({'error': 'PDF document not found.'}, status=status.HTTP_404_NOT_FOUND)

