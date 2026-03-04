export interface SecretPattern {
  id: string;
  description: string;
  regex: RegExp;
  captureGroup?: number;
}

export const SECRET_PATTERNS: SecretPattern[] = [
  // AWS
  {
    id: "aws-access-key",
    description: "AWS Access Key ID detected",
    regex: /\bAKIA[0-9A-Z]{16}\b/,
  },
  {
    id: "aws-secret-key",
    description: "AWS Secret Access Key detected",
    regex: /(?:aws_secret_access_key|aws_secret|secret_key)\s*[=:]\s*["']?([A-Za-z0-9/+=]{40})["']?/i,
    captureGroup: 1,
  },

  // GitHub
  {
    id: "github-pat",
    description: "GitHub Personal Access Token detected",
    regex: /\bghp_[a-zA-Z0-9]{36}\b/,
  },
  {
    id: "github-oauth",
    description: "GitHub OAuth Access Token detected",
    regex: /\bgho_[a-zA-Z0-9]{36}\b/,
  },
  {
    id: "github-user-to-server",
    description: "GitHub User-to-Server Token detected",
    regex: /\bghu_[a-zA-Z0-9]{36}\b/,
  },
  {
    id: "github-server-to-server",
    description: "GitHub Server-to-Server Token detected",
    regex: /\bghs_[a-zA-Z0-9]{36}\b/,
  },
  {
    id: "github-refresh",
    description: "GitHub Refresh Token detected",
    regex: /\bghr_[a-zA-Z0-9]{36}\b/,
  },
  {
    id: "github-fine-grained",
    description: "GitHub Fine-Grained PAT detected",
    regex: /\bgithub_pat_[a-zA-Z0-9]{22}_[a-zA-Z0-9]{59}\b/,
  },

  // Stripe
  {
    id: "stripe-secret",
    description: "Stripe Secret Key detected",
    regex: /\bsk_live_[a-zA-Z0-9]{24,}\b/,
  },
  {
    id: "stripe-restricted",
    description: "Stripe Restricted Key detected",
    regex: /\brk_live_[a-zA-Z0-9]{24,}\b/,
  },

  // Supabase
  {
    id: "supabase-service-role",
    description: "Supabase Service Role Key detected",
    regex: /\beyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9\.[a-zA-Z0-9_-]{50,}\.[a-zA-Z0-9_-]{20,}\b/,
  },

  // Private keys
  {
    id: "private-key",
    description: "Private key detected",
    regex: /-----BEGIN\s+(RSA |EC |DSA |OPENSSH |PGP )?PRIVATE KEY-----/,
  },

  // Google / Firebase
  {
    id: "google-api-key",
    description: "Google API Key detected",
    regex: /\bAIza[0-9A-Za-z_-]{35}\b/,
  },
  {
    id: "firebase-service-account",
    description: "Firebase/GCP Service Account JSON detected",
    regex: /"type"\s*:\s*"service_account"/,
  },

  // Slack
  {
    id: "slack-bot-token",
    description: "Slack Bot Token detected",
    regex: /\bxoxb-[0-9]{10,}-[0-9]{10,}-[a-zA-Z0-9]{24,}\b/,
  },
  {
    id: "slack-webhook",
    description: "Slack Webhook URL detected",
    regex: /https:\/\/hooks\.slack\.com\/services\/T[A-Z0-9]+\/B[A-Z0-9]+\/[a-zA-Z0-9]+/,
  },

  // Twilio
  {
    id: "twilio-api-key",
    description: "Twilio API Key detected",
    regex: /\bSK[0-9a-fA-F]{32}\b/,
  },

  // SendGrid
  {
    id: "sendgrid-api-key",
    description: "SendGrid API Key detected",
    regex: /\bSG\.[a-zA-Z0-9_-]{22}\.[a-zA-Z0-9_-]{43}\b/,
  },

  // npm
  {
    id: "npm-token",
    description: "npm Access Token detected",
    regex: /\bnpm_[a-zA-Z0-9]{36}\b/,
  },

  // Heroku
  {
    id: "heroku-api-key",
    description: "Heroku API Key detected",
    regex: /(?:heroku_api_key|heroku_key|HEROKU_API_KEY)\s*[=:]\s*["']?([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})["']?/i,
    captureGroup: 1,
  },

  // Generic secrets with context
  {
    id: "generic-password",
    description: "Hardcoded password detected",
    regex: /(?:password|passwd|pwd)\s*[=:]\s*["']([^"']{8,})["']/i,
    captureGroup: 1,
  },
  {
    id: "generic-secret",
    description: "Hardcoded secret detected",
    regex: /(?:secret|token|api_key|apikey|access_key)\s*[=:]\s*["']([^"']{8,})["']/i,
    captureGroup: 1,
  },
  {
    id: "generic-connection-string",
    description: "Database connection string detected",
    regex: /(?:mongodb|postgres|mysql|redis|amqp):\/\/[^/\s"']{8,}@[^/\s"']+/i,
  },

  // Azure
  {
    id: "azure-storage-key",
    description: "Azure Storage Account Key detected",
    regex: /(?:AccountKey|account_key)\s*=\s*([A-Za-z0-9+/=]{44,88})/i,
    captureGroup: 1,
  },

  // OpenAI
  {
    id: "openai-api-key",
    description: "OpenAI API Key detected",
    regex: /\bsk-[a-zA-Z0-9]{20}T3BlbkFJ[a-zA-Z0-9]{20}\b/,
  },
  {
    id: "openai-project-key",
    description: "OpenAI Project API Key detected",
    regex: /\bsk-proj-[a-zA-Z0-9_-]{40,}\b/,
  },

  // Anthropic
  {
    id: "anthropic-api-key",
    description: "Anthropic API Key detected",
    regex: /\bsk-ant-[a-zA-Z0-9_-]{40,}\b/,
  },
];
