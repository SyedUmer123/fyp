#!/usr/bin/env python3
"""
Quick debug script to test the full recommendations flow.
"""
import sys
import json
from optimizer import get_recommendations
from resource_discovery import discover_all

def test_full_flow():
    user_id = "c3cc6c12-3d88-4e4a-b83f-1b0faad69a29"
    
    print("=" * 70)
    print("STEP 1: Discover AWS Resources")
    print("=" * 70)
    
    try:
        discovery = discover_all(user_id, "us-east-1")
        ec2_instances = discovery.get("ec2_instances", [])
        rds_instances = discovery.get("rds_instances", [])
        s3_buckets = discovery.get("s3_buckets", [])
        
        print(f"✓ Found: {len(ec2_instances)} EC2, {len(rds_instances)} RDS, {len(s3_buckets)} S3\n")
        
        for ec2 in ec2_instances[:2]:  # Show first 2
            print(f"  EC2: {ec2.get('instance_id')} - {ec2.get('name', 'no-name')}")
        for rds in rds_instances[:2]:
            print(f"  RDS: {rds.get('db_identifier')} - {rds.get('engine', 'unknown')}")
        for s3 in s3_buckets[:2]:
            print(f"  S3:  {s3.get('bucket_name')}")
    except Exception as e:
        print(f"✗ Error discovering resources: {e}")
        import traceback
        traceback.print_exc()
        return
    
    print("\n" + "=" * 70)
    print("STEP 2: Generate Recommendations")
    print("=" * 70 + "\n")
    
    try:
        recommendations = get_recommendations(user_id)
        print(f"✓ Generated {len(recommendations)} recommendations\n")
        
        for i, rec in enumerate(recommendations, 1):
            print(f"Recommendation #{i}:")
            print(f"  Title: {rec.get('title')}")
            print(f"  Service: {rec.get('service')}")
            print(f"  Savings: {rec.get('savings')}")
            print(f"  Safety: {rec.get('_raw_recommendation', {}).get('safety_tag', 'N/A')}")
            print(f"  Resource ID: {rec.get('_raw_recommendation', {}).get('resource_id', 'N/A')}")
            print(f"  Has _raw_recommendation: {'_raw_recommendation' in rec}")
            print(f"  _raw_recommendation keys: {list(rec.get('_raw_recommendation', {}).keys())}")
            print()
    except Exception as e:
        print(f"✗ Error generating recommendations: {e}")
        import traceback
        traceback.print_exc()
        return

if __name__ == "__main__":
    test_full_flow()
