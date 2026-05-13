import pandas as pd
import io
from typing import Dict, List, Tuple
from datetime import datetime, timedelta
import json

class CURParser:
    """Parse and process AWS Cost and Usage Report data"""
    
    def __init__(self):
        self.data = None
        self.processed_data = None
        
    def parse_csv(self, file_content: bytes) -> Dict:
        """Parse CSV file and extract relevant columns"""
        try:
            # Read CSV
            self.data = pd.read_csv(io.BytesIO(file_content))
            
            # Standardize column names (AWS CUR has specific column names)
            # Handle both standard and custom CUR formats
            if 'product/serviceName' in self.data.columns:
                service_col = 'product/serviceName'
            elif 'service' in self.data.columns:
                service_col = 'service'
            else:
                # For sample data, use 'Service'
                service_col = 'Service'
            
            # Extract unique services
            services = self.data[service_col].unique() if service_col in self.data.columns else []
            
            return {
                "rows": len(self.data),
                "services": list(services),
                "columns": list(self.data.columns),
                "raw_data": self.data.to_dict(orient='records')[:20]  # First 20 rows
            }
        except Exception as e:
            raise ValueError(f"Failed to parse CUR file: {str(e)}")
    
    def process_data(self) -> Dict:
        """Process and aggregate CUR data"""
        if self.data is None:
            raise ValueError("No data loaded. Parse CSV first.")
        
        # Determine the correct column names
        service_col = 'Service' if 'Service' in self.data.columns else 'product/serviceName'
        cost_col = 'Cost' if 'Cost' in self.data.columns else 'unblendedCost'
        region_col = 'Region' if 'Region' in self.data.columns else 'product/region'
        
        # Create a copy for processing
        df = self.data.copy()
        
        # Ensure cost is numeric
        if cost_col in df.columns:
            df[cost_col] = pd.to_numeric(df[cost_col], errors='coerce').fillna(0)
        
        # Aggregate by service
        service_breakdown = {}
        if service_col in df.columns and cost_col in df.columns:
            service_costs = df.groupby(service_col)[cost_col].sum().to_dict()
            service_breakdown = {k: float(v) for k, v in service_costs.items()}
        
        # Calculate total cost
        total_cost = sum(service_breakdown.values())
        
        # Regional breakdown
        regional_breakdown = {}
        if region_col in df.columns and cost_col in df.columns:
            regional_costs = df.groupby(region_col)[cost_col].sum().to_dict()
            regional_breakdown = {k: float(v) for k, v in regional_costs.items()}
        
        self.processed_data = {
            "total_cost": round(total_cost, 2),
            "service_breakdown": service_breakdown,
            "regional_breakdown": regional_breakdown,
            "resource_count": len(df),
            "date_range": "Past 30 days"
        }
        
        return self.processed_data
    
    def get_anomalies(self) -> List[Dict]:
        """Detect cost anomalies"""
        if self.processed_data is None:
            raise ValueError("Process data first.")
        
        # Simple anomaly detection based on service cost distribution
        service_breakdown = self.processed_data.get("service_breakdown", {})
        
        if not service_breakdown:
            return []
        
        services = list(service_breakdown.values())
        mean_cost = sum(services) / len(services) if services else 0
        
        anomalies = []
        for service, cost in service_breakdown.items():
            if cost > mean_cost * 1.5:  # 50% above average
                anomalies.append({
                    "service": service,
                    "cost": round(cost, 2),
                    "deviation": round(((cost - mean_cost) / mean_cost * 100), 2),
                    "severity": "high" if cost > mean_cost * 2 else "medium"
                })
        
        return sorted(anomalies, key=lambda x: x['cost'], reverse=True)
