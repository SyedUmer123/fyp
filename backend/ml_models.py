import numpy as np
from sklearn.ensemble import IsolationForest
from sklearn.linear_model import LinearRegression
from typing import Dict, List, Tuple
import json

class CostPredictionModel:
    """Predict future costs based on historical data"""
    
    def __init__(self):
        self.model = LinearRegression()
        self.is_trained = False
    
    def train(self, historical_costs: List[float]):
        """Train cost prediction model"""
        if len(historical_costs) < 3:
            self.is_trained = False
            return
        
        X = np.array(range(len(historical_costs))).reshape(-1, 1)
        y = np.array(historical_costs)
        
        try:
            self.model.fit(X, y)
            self.is_trained = True
        except:
            self.is_trained = False
    
    def predict_next_30_days(self, total_cost: float) -> Dict:
        """Predict cost for next 30 days"""
        if not self.is_trained:
            # Simple projection if not trained
            daily_cost = total_cost / 30
            return {
                "predicted_cost": round(total_cost, 2),
                "daily_average": round(daily_cost, 2),
                "confidence": 0.6,
                "trend": "stable"
            }
        
        # Use the model to predict
        future_days = np.array([30]).reshape(-1, 1)
        predicted_total = max(0, float(self.model.predict(future_days)[0]))
        
        daily_cost = predicted_total / 30
        
        return {
            "predicted_cost": round(predicted_total, 2),
            "daily_average": round(daily_cost, 2),
            "confidence": 0.85,
            "trend": "increasing" if self.model.coef_[0] > 0 else "decreasing"
        }


class AnomalyDetector:
    """Detect anomalies in cost data"""
    
    def __init__(self):
        self.model = IsolationForest(contamination=0.1, random_state=42)
        self.is_trained = False
    
    def detect(self, costs: List[float]) -> List[int]:
        """Detect anomalies in cost data"""
        if len(costs) < 5:
            return []
        
        X = np.array(costs).reshape(-1, 1)
        predictions = self.model.fit_predict(X)
        
        # -1 indicates anomaly
        return [i for i, pred in enumerate(predictions) if pred == -1]


class GreenScoreCalculator:
    """Calculate environmental and cost efficiency score"""
    
    @staticmethod
    def calculate(processed_data: Dict, anomalies: List[Dict]) -> Dict:
        """
        Calculate green score (0-100)
        Based on:
        - Cost efficiency (lower is better)
        - Resource utilization (extrapolated from data)
        - Anomaly presence (fewer anomalies = higher score)
        """
        total_cost = processed_data.get("total_cost", 0)
        service_breakdown = processed_data.get("service_breakdown", {})
        
        # Base score
        base_score = 70
        
        # Cost efficiency factor (0-20 points)
        # Assume baseline of $1000/month is ideal
        ideal_cost = 1000
        if total_cost > 0:
            cost_factor = min(20, (ideal_cost / total_cost) * 20)
        else:
            cost_factor = 20
        
        # Service diversity factor (0-10 points)
        # Using multiple services efficiently = higher score
        service_count = len(service_breakdown)
        diversity_factor = min(10, service_count * 2)
        
        # Anomaly factor (-10 to 0)
        anomaly_factor = -min(10, len(anomalies) * 2)
        
        # EC2 optimization factor (specific to compute efficiency)
        ec2_cost = service_breakdown.get("EC2", 0)
        ec2_factor = 0
        if ec2_cost > 0 and total_cost > 0:
            ec2_ratio = ec2_cost / total_cost
            if ec2_ratio > 0.6:
                ec2_factor = -5  # Heavy EC2 usage might indicate inefficiency
            elif ec2_ratio < 0.3:
                ec2_factor = 3  # Well-balanced
        
        # Calculate final score
        green_score = base_score + cost_factor + diversity_factor + anomaly_factor + ec2_factor
        green_score = max(0, min(100, green_score))
        
        # Determine rating
        if green_score >= 80:
            rating = "Excellent"
            description = "Your cloud infrastructure is highly optimized"
        elif green_score >= 60:
            rating = "Good"
            description = "Your cloud infrastructure is reasonably optimized"
        elif green_score >= 40:
            rating = "Fair"
            description = "There are several optimization opportunities"
        else:
            rating = "Poor"
            description = "Your cloud infrastructure needs significant optimization"
        
        return {
            "score": round(green_score, 1),
            "rating": rating,
            "description": description,
            "factors": {
                "cost_efficiency": round(cost_factor, 1),
                "service_diversity": round(diversity_factor, 1),
                "anomalies": round(anomaly_factor, 1),
                "ec2_optimization": round(ec2_factor, 1)
            }
        }
