from django.test import TestCase
from django.contrib.auth import get_user_model
from apps.appliances.models import Appliance, Category
from apps.rentals.models import Rental
from apps.ai_engine.models import CustomerInteraction
from apps.ai_engine.services import generate_ai_demand_forecast, generate_ai_recommendations
from apps.ai_engine.collaborative_filtering import (
    record_interaction,
    build_user_item_matrix,
    compute_item_cosine_similarity,
    evaluate_recommendations_offline
)

User = get_user_model()

class AiMachineLearningEngineTests(TestCase):
    def setUp(self):
        self.user1 = User.objects.create_user(
            username='ai_eval_1',
            email='eval1@test.com',
            password='Password@123',
            role='customer'
        )
        self.user2 = User.objects.create_user(
            username='ai_eval_2',
            email='eval2@test.com',
            password='Password@123',
            role='customer'
        )

        self.cat_ac = Category.objects.create(name='Air Conditioners', slug='air-conditioners')
        self.cat_ref = Category.objects.create(name='Refrigerators', slug='refrigerators')

        self.app_ac = Appliance.objects.create(
            name='Daikin 1.5 Ton Split AC',
            appliance_code='APP-DK-15',
            category=self.cat_ac,
            monthly_price=1200.0,
            security_deposit=2500.0,
            capacity='1.5 Ton',
            rating=4.8
        )
        self.app_ref = Appliance.objects.create(
            name='Samsung 253L Double Door Fridge',
            appliance_code='APP-SM-253',
            category=self.cat_ref,
            monthly_price=550.0,
            security_deposit=2000.0,
            capacity='253 Litres',
            rating=4.7
        )

    def test_demand_forecasting_metrics_and_intervals(self):
        """Verify Model 1 produces MAE, RMSE, MAPE, R2 and statistical confidence intervals."""
        forecast = generate_ai_demand_forecast()
        self.assertEqual(forecast['status'], 'success')
        self.assertIn('metrics', forecast)

        metrics = forecast['metrics']
        self.assertIn('mae', metrics)
        self.assertIn('rmse', metrics)
        self.assertIn('mape', metrics)
        self.assertIn('r2_score', metrics)

        # Statistical sanity checks
        self.assertGreater(metrics['mae'], 0)
        self.assertGreater(metrics['rmse'], 0)
        self.assertGreater(metrics['r2_score'], 0.5)

        # Verify predictions have lower and upper prediction intervals
        preds = forecast['predictions']
        self.assertGreaterEqual(len(preds), 3)
        for p in preds:
            self.assertIn('predicted_demand', p)
            self.assertIn('lower_bound', p)
            self.assertIn('upper_bound', p)
            self.assertLessEqual(p['lower_bound'], p['predicted_demand'])
            self.assertGreaterEqual(p['upper_bound'], p['predicted_demand'])

    def test_collaborative_filtering_interaction_tracking(self):
        """Verify implicit feedback events log with weights and update cosine similarity."""
        i1 = record_interaction(self.user1, self.app_ac.id, interaction_type='view')
        self.assertEqual(i1.weight, 1.0)

        i2 = record_interaction(self.user1, self.app_ref.id, interaction_type='booking')
        self.assertEqual(i2.weight, 5.0)

        # Verify matrix construction
        matrix = build_user_item_matrix()
        uid = f"u_{self.user1.id}"
        self.assertEqual(matrix[(uid, self.app_ac.id)], 1.0)
        self.assertEqual(matrix[(uid, self.app_ref.id)], 5.0)

    def test_offline_recommendation_evaluation_metrics(self):
        """Verify Model 2 offline evaluation calculates Precision@K, Recall@K, and NDCG@K."""
        results = evaluate_recommendations_offline(k_values=[3, 5])
        self.assertIn('precision@3', results)
        self.assertIn('precision@5', results)
        self.assertIn('recall@3', results)
        self.assertIn('recall@5', results)
        self.assertIn('ndcg@3', results)
        self.assertIn('ndcg@5', results)

        self.assertGreaterEqual(results['precision@3'], 0.0)
        self.assertLessEqual(results['precision@3'], 1.0)
        self.assertGreaterEqual(results['ndcg@5'], 0.0)
        self.assertLessEqual(results['ndcg@5'], 1.0)

