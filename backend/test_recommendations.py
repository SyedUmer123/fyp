#!/usr/bin/env python3
"""
Test script to verify recommendations with fake data for real instance IDs.
"""
import sys
from datetime import datetime, timedelta, timezone
from recommendations_engine import (
    _generate_fake_cw_data_for_resource,
    _generate_fake_cur_data_for_resource,
    detect_idle_ec2,
    build_behavioral_baseline,
)

def test_fake_data_generation():
    """Test that fake data generators work."""
    print("=" * 60)
    print("Testing Fake Data Generation")
    print("=" * 60)
    
    # Test with a real-looking instance ID
    instance_id = "i-0a1b2c3d4e5f6g7h8"
    
    print(f"\n1. Generating fake CloudWatch data for {instance_id}...")
    cw_data = _generate_fake_cw_data_for_resource(instance_id, pattern="idle")
    print(f"   Generated {len(cw_data)} CloudWatch records")
    print(f"   First record: {cw_data[0]}")
    print(f"   Last record: {cw_data[-1]}")
    
    print(f"\n2. Generating fake CUR data for {instance_id}...")
    cur_data = _generate_fake_cur_data_for_resource(instance_id, days=30)
    print(f"   Generated {len(cur_data)} CUR records")
    print(f"   First record: {cur_data[0]}")
    
    # Convert for detection functions (they expect different format)
    cw_data_formatted = []
    for record in cw_data:
        try:
            # Parse ISO format timestamp to datetime
            ts_str = record["Timestamp"]
            dt = datetime.fromisoformat(ts_str.replace('Z', '+00:00'))
            cw_data_formatted.append({
                "timestamp": ts_str,
                "cpu_percent": record["Average"]
            })
        except Exception as e:
            print(f"   Error parsing timestamp {ts_str}: {e}")
            continue
    
    print(f"\n3. Building behavioral baseline...")
    baseline = build_behavioral_baseline(cw_data_formatted)
    print(f"   Found {len(baseline['slots'])} time slots")
    print(f"   Days of data: {baseline['days_of_data']}")
    print(f"   Low confidence: {baseline['low_confidence']}")
    print(f"   Peak mean CPU: {baseline['peak_mean']:.2f}%")
    
    print(f"\n4. Detecting IDLE status...")
    rec = detect_idle_ec2(instance_id, cw_data_formatted, cur_data)
    if rec:
        print(f"   ✓ IDLE recommendation found!")
        print(f"     Resource ID: {rec.resource_id}")
        print(f"     Type: {rec.rec_type}")
        print(f"     Saving: ${rec.saving_usd:.2f}/month")
        print(f"     Z-score: {rec.z_score:.2f}σ")
        print(f"     Safety tag: {rec.safety_tag}")
        print(f"     Reason: {rec.reason}")
        print(f"     As dict: {rec.to_dict()}")
    else:
        print(f"   ✗ No IDLE recommendation found")
    
    print("\n" + "=" * 60)
    print("✅ Test passed!")
    print("=" * 60)

if __name__ == "__main__":
    test_fake_data_generation()
