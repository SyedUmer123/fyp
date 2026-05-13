import sqlite3
import os

db_path = 'cloudbuddy.db'
if not os.path.exists(db_path):
    print(f"Error: {db_path} not found in {os.getcwd()}")
    exit()

conn = sqlite3.connect(db_path)
conn.row_factory = sqlite3.Row

for table in ['daily_usage', 'forecasts', 'users', 'user_credentials']:
    print(f"\n=== {table} table ===")
    try:
        count = conn.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0]
        print(f"Total rows: {count}")
        rows = conn.execute(f"SELECT * FROM {table} LIMIT 5").fetchall()
        for r in rows:
            print(dict(r))
    except sqlite3.OperationalError as e:
        print(f"Table {table} does not exist or error: {e}")

conn.close()
