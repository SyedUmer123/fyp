import { authHeaders } from './auth';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

export interface AnalysisResponse {
  report_id: string;
  status: string;
  message: string;
  analysis: {
    raw_data: any;
    processed_data: any;
    anomalies: any[];
    predictions: any;
    green_score: any;
    recommendations: any[];
    total_potential_savings: number;
  };
}

export interface RecommendationsResponse {
  recommendations: any[];
  total_potential_savings: number;
  green_score: any;
}

export interface AWSCredentialsStatus {
  exists: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface AWSTestResult {
  success: boolean;
  account?: string;
  arn?: string;
  user_id?: string;
}

// -----------------------------------------------------------------------
// Resource Discovery types
// -----------------------------------------------------------------------

export interface AWSAccount {
  account_id: string;
  arn: string;
  user_id_aws: string;
}

export interface EC2Instance {
  instance_id: string;
  name: string | null;
  state: string;
  instance_type: string;
  availability_zone: string;
  public_ip: string | null;
  private_ip: string;
  launch_time: string;
  platform: string;
  key_name: string | null;
  vpc_id: string;
  subnet_id: string;
  security_groups: string[];
  tags: Record<string, string>;
}

export interface RDSInstance {
  db_identifier: string;
  status: string;
  engine: string;
  engine_version: string;
  instance_class: string;
  allocated_storage_gb: number;
  multi_az: boolean;
  endpoint: string;
  port: number;
  publicly_accessible: boolean;
  storage_encrypted: boolean;
}

export interface S3Bucket {
  bucket_name: string;
  creation_date: string;
  region: string;
  lifecycle_rules_count: number;
}

export interface ResourceDiscoverySummary {
  total_ec2: number;
  ec2_running: number;
  ec2_stopped: number;
  total_rds: number;
  rds_available: number;
  rds_stopped: number;
  total_s3: number;
}

export interface ResourceDiscovery {
  account: AWSAccount | null;
  region: string;
  ec2_instances: EC2Instance[];
  rds_instances: RDSInstance[];
  s3_buckets: S3Bucket[];
  summary: ResourceDiscoverySummary;
  errors: string[];
}

export const apiClient = {
  /**
   * Upload a CUR file for analysis
   */
  async uploadCUR(file: File): Promise<AnalysisResponse> {
    const formData = new FormData();
    formData.append('file', file);

    const response = await fetch(`${API_BASE_URL}/api/upload`, {
      method: 'POST',
      body: formData,
    });

    if (!response.ok) {
      throw new Error('Failed to upload CUR file');
    }

    return response.json();
  },

  /**
   * Analyze sample data without file upload
   */
  async analyzeSample(): Promise<AnalysisResponse> {
    const response = await fetch(`${API_BASE_URL}/api/analyze-sample`, {
      method: 'POST',
    });

    if (!response.ok) {
      throw new Error('Failed to analyze sample data');
    }

    return response.json();
  },

  /**
   * Get full analysis for a report
   */
  async getAnalysis(reportId: string) {
    const response = await fetch(`${API_BASE_URL}/api/analysis/${reportId}`);

    if (!response.ok) {
      throw new Error('Failed to fetch analysis');
    }

    return response.json();
  },

  /**
   * Get green score for a report
   */
  async getGreenScore(reportId: string) {
    const response = await fetch(`${API_BASE_URL}/api/green-score/${reportId}`);

    if (!response.ok) {
      throw new Error('Failed to fetch green score');
    }

    return response.json();
  },

  /**
   * Get recommendations for a report
   */
  async getRecommendations(reportId: string): Promise<RecommendationsResponse> {
    const response = await fetch(`${API_BASE_URL}/api/recommendations/${reportId}`);

    if (!response.ok) {
      throw new Error('Failed to fetch recommendations');
    }

    return response.json();
  },

  /**
   * Health check for backend
   */
  async healthCheck(): Promise<boolean> {
    try {
      const response = await fetch(`${API_BASE_URL}/health`);
      return response.ok;
    } catch {
      return false;
    }
  },

  // -----------------------------------------------------------------------
  // AWS Credentials
  // -----------------------------------------------------------------------

  /**
   * Save or update AWS credentials
   */
  async saveCredentials(accessKey: string, secretKey: string): Promise<void> {
    const response = await fetch(`${API_BASE_URL}/api/credentials`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders() },
      body: JSON.stringify({
        aws_access_key_id: accessKey,
        aws_secret_access_key: secretKey,
      }),
    });

    if (!response.ok) {
      const err = await response.json().catch(() => ({ detail: 'Failed to save credentials' }));
      throw new Error(err.detail || 'Failed to save credentials');
    }
  },

  /**
   * Get credential status (exists / timestamps, no plaintext keys)
   */
  async getCredentialsStatus(): Promise<AWSCredentialsStatus> {
    const response = await fetch(`${API_BASE_URL}/api/credentials`, {
      headers: { ...authHeaders() },
    });

    if (!response.ok) {
      throw new Error('Failed to fetch credential status');
    }

    return response.json();
  },

  /**
   * Delete stored credentials
   */
  async deleteCredentials(): Promise<void> {
    const response = await fetch(`${API_BASE_URL}/api/credentials`, {
      method: 'DELETE',
      headers: { ...authHeaders() },
    });

    if (!response.ok) {
      throw new Error('Failed to delete credentials');
    }
  },

  /**
   * Test stored credentials by calling AWS STS
   */
  async testCredentials(): Promise<AWSTestResult> {
    const response = await fetch(`${API_BASE_URL}/api/credentials/test`, {
      method: 'POST',
      headers: { ...authHeaders() },
    });

    if (!response.ok) {
      const err = await response.json().catch(() => ({ detail: 'Connection test failed' }));
      throw new Error(err.detail || 'Connection test failed');
    }

    return response.json();
  },

  // -----------------------------------------------------------------------
  // Resource Discovery
  // -----------------------------------------------------------------------

  /**
   * Discover live AWS resources (EC2, RDS, S3) in a given region
   */
  async discoverResources(region = 'us-east-1'): Promise<ResourceDiscovery> {
    const response = await fetch(`${API_BASE_URL}/api/resources/discover?region=${region}`, {
      headers: { ...authHeaders() },
    });

    if (!response.ok) {
      const err = await response.json().catch(() => ({ detail: 'Resource discovery failed' }));
      throw new Error(err.detail || 'Resource discovery failed');
    }

    return response.json();
  },

  // -----------------------------------------------------------------------
  // Automation (preview → confirm → rollback)
  // -----------------------------------------------------------------------

  /**
   * Trigger a preflight check and create a pending automation action
   */
  async automationTrigger(payload: AutomationPayload): Promise<AutomationPreview> {
    const response = await fetch(`${API_BASE_URL}/automate/trigger`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders() },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const err = await response.json().catch(() => ({ detail: 'Preflight failed' }));
      throw new Error(Array.isArray(err.detail) ? err.detail.join('; ') : err.detail || 'Preflight failed');
    }

    return response.json();
  },

  /**
   * Confirm (execute) a pending automation action
   */
  async automationConfirm(logId: string): Promise<AutomationResult> {
    const response = await fetch(`${API_BASE_URL}/automate/confirm/${logId}`, {
      method: 'POST',
      headers: { ...authHeaders() },
    });

    if (!response.ok) {
      const err = await response.json().catch(() => ({ detail: 'Confirm failed' }));
      throw new Error(err.detail || 'Confirm failed');
    }

    return response.json();
  },

  /**
   * Rollback a previously successful automation action
   */
  async automationRollback(logId: string): Promise<{ log_id: string; message: string }> {
    const response = await fetch(`${API_BASE_URL}/automate/rollback/${logId}`, {
      method: 'POST',
      headers: { ...authHeaders() },
    });

    if (!response.ok) {
      const err = await response.json().catch(() => ({ detail: 'Rollback failed' }));
      throw new Error(err.detail || 'Rollback failed');
    }

    return response.json();
  },

  /**
   * Get automation audit log entries
   */
  async automationLog(limit = 20, offset = 0): Promise<AutomationLogEntry[]> {
    const response = await fetch(`${API_BASE_URL}/automate/log?limit=${limit}&offset=${offset}`, {
      headers: { ...authHeaders() },
    });

    if (!response.ok) {
      throw new Error('Failed to fetch automation log');
    }

    return response.json();
  },

  /**
   * Check automation AWS credentials health
   */
  async automationHealthCredentials(): Promise<{ status: string; account?: string; arn?: string }> {
    const response = await fetch(`${API_BASE_URL}/automate/health/credentials`, {
      headers: { ...authHeaders() },
    });

    if (!response.ok) {
      const err = await response.json().catch(() => ({ detail: 'Credential check failed' }));
      throw new Error(err.detail || 'Credential check failed');
    }

    return response.json();
  },
};

// -----------------------------------------------------------------------
// Automation Types
// -----------------------------------------------------------------------

export interface AutomationPayload {
  action: string;
  resource_id: string;
  region: string;
  reason: string;
  estimated_saving_usd?: number | null;
  params?: Record<string, any>;
}

export interface AutomationPreview {
  log_id: string;
  action: string;
  resource_id: string;
  region: string;
  preview_message: string;
  before_state: Record<string, any>;
  estimated_saving_usd: number | null;
  preflight_passed: boolean;
  preflight_warnings: string[];
}

export interface AutomationResult {
  log_id: string;
  status: string;
  message: string;
  after_state: Record<string, any> | null;
}

export interface AutomationLogEntry {
  id: string;
  created_at: string;
  action: string;
  resource_id: string;
  region: string;
  reason: string;
  estimated_saving_usd: number | null;
  params: Record<string, any>;
  before_state: Record<string, any>;
  after_state: Record<string, any> | null;
  status: string;
  error_message: string | null;
}
