# InsightDashboard Deployment Guide

## Quick Start

### Prerequisites
- Node.js 18+ 
- Docker and Docker Compose
- PostgreSQL (or use Docker)
- OpenAI API Key

### 1. Clone and Setup
```bash
git clone <repository-url>
cd InsightDashboard

# Run setup script (Linux/Mac)
./scripts/setup.sh

# Or manually install dependencies
npm run install-all
```

### 2. Environment Configuration
```bash
# Copy environment files
cp backend/env.example backend/.env

# Edit backend/.env with your configuration:
DATABASE_URL=postgresql://username:password@localhost:5432/insight_dashboard
OPENAI_API_KEY=your_openai_api_key_here
JWT_SECRET=your_super_secret_jwt_key_here
```

### 3. Start the Application

#### Option A: Docker (Recommended)
```bash
# Start all services
npm run docker:up

# View logs
docker-compose logs -f

# Stop services
npm run docker:down
```

#### Option B: Development Mode
```bash
# Start in development mode
npm run dev
```

### 4. Access the Application
- Frontend: http://localhost:3000
- Backend API: http://localhost:5000
- Database: localhost:5432

## Production Deployment

### Docker Production Setup

1. **Update Environment Variables**
```bash
# Production .env
NODE_ENV=production
DATABASE_URL=postgresql://user:pass@db:5432/insight_dashboard
OPENAI_API_KEY=your_production_openai_key
JWT_SECRET=your_very_secure_jwt_secret
CORS_ORIGIN=https://yourdomain.com
```

2. **Build and Deploy**
```bash
# Build production images
docker-compose -f docker-compose.prod.yml build

# Deploy
docker-compose -f docker-compose.prod.yml up -d
```

### Kubernetes Deployment

1. **Create Namespace**
```bash
kubectl create namespace insight-dashboard
```

2. **Deploy with Helm**
```bash
# Install Helm chart
helm install insight-dashboard ./helm/insight-dashboard \
  --namespace insight-dashboard \
  --set image.tag=latest \
  --set ingress.host=yourdomain.com
```

3. **Configure Ingress**
```yaml
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: insight-dashboard-ingress
  annotations:
    nginx.ingress.kubernetes.io/rewrite-target: /
spec:
  rules:
  - host: yourdomain.com
    http:
      paths:
      - path: /
        pathType: Prefix
        backend:
          service:
            name: insight-dashboard-frontend
            port:
              number: 80
      - path: /api
        pathType: Prefix
        backend:
          service:
            name: insight-dashboard-backend
            port:
              number: 5000
```

### AWS Deployment

1. **ECS with Fargate**
```bash
# Build and push to ECR
aws ecr get-login-password --region us-east-1 | docker login --username AWS --password-stdin <account>.dkr.ecr.us-east-1.amazonaws.com

docker build -t insight-dashboard-backend ./backend
docker tag insight-dashboard-backend:latest <account>.dkr.ecr.us-east-1.amazonaws.com/insight-dashboard-backend:latest
docker push <account>.dkr.ecr.us-east-1.amazonaws.com/insight-dashboard-backend:latest
```

2. **RDS PostgreSQL Setup**
```bash
# Create RDS instance
aws rds create-db-instance \
  --db-instance-identifier insight-dashboard-db \
  --db-instance-class db.t3.micro \
  --engine postgres \
  --master-username postgres \
  --master-user-password your-secure-password \
  --allocated-storage 20
```

3. **Application Load Balancer**
```bash
# Create ALB
aws elbv2 create-load-balancer \
  --name insight-dashboard-alb \
  --subnets subnet-12345 subnet-67890 \
  --security-groups sg-12345
```

### Azure Deployment

1. **Container Instances**
```bash
# Deploy to Azure Container Instances
az container create \
  --resource-group myResourceGroup \
  --name insight-dashboard \
  --image your-registry/insight-dashboard:latest \
  --dns-name-label insight-dashboard \
  --ports 3000 5000
```

2. **Azure Database for PostgreSQL**
```bash
# Create PostgreSQL server
az postgres server create \
  --resource-group myResourceGroup \
  --name insight-dashboard-db \
  --location eastus \
  --admin-user postgres \
  --admin-password your-secure-password \
  --sku-name GP_Gen5_2
```

## Monitoring and Logging

### Prometheus + Grafana
```yaml
# prometheus.yml
global:
  scrape_interval: 15s

scrape_configs:
  - job_name: 'insight-dashboard'
    static_configs:
      - targets: ['backend:5000']
    metrics_path: '/metrics'
```

### ELK Stack
```yaml
# docker-compose.monitoring.yml
version: '3.8'
services:
  elasticsearch:
    image: docker.elastic.co/elasticsearch/elasticsearch:7.15.0
    environment:
      - discovery.type=single-node
    ports:
      - "9200:9200"

  kibana:
    image: docker.elastic.co/kibana/kibana:7.15.0
    ports:
      - "5601:5601"
    depends_on:
      - elasticsearch

  logstash:
    image: docker.elastic.co/logstash/logstash:7.15.0
    volumes:
      - ./logstash.conf:/usr/share/logstash/pipeline/logstash.conf
    depends_on:
      - elasticsearch
```

## Security Considerations

### 1. Environment Variables
- Use strong, unique JWT secrets
- Rotate API keys regularly
- Never commit secrets to version control

### 2. Database Security
```sql
-- Create dedicated database user
CREATE USER insight_user WITH PASSWORD 'secure_password';
GRANT CONNECT ON DATABASE insight_dashboard TO insight_user;
GRANT USAGE ON SCHEMA public TO insight_user;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO insight_user;
```

### 3. Network Security
```yaml
# docker-compose.security.yml
version: '3.8'
services:
  backend:
    networks:
      - internal
    environment:
      - DATABASE_URL=postgresql://user:pass@postgres:5432/db

  postgres:
    networks:
      - internal
    # No external ports exposed

networks:
  internal:
    driver: bridge
    internal: true
```

### 4. SSL/TLS
```nginx
# nginx.conf
server {
    listen 443 ssl http2;
    server_name yourdomain.com;
    
    ssl_certificate /etc/ssl/certs/yourdomain.crt;
    ssl_certificate_key /etc/ssl/private/yourdomain.key;
    
    location / {
        proxy_pass http://frontend:3000;
    }
    
    location /api {
        proxy_pass http://backend:5000;
    }
}
```

## Scaling Considerations

### Horizontal Scaling
```yaml
# docker-compose.scale.yml
version: '3.8'
services:
  backend:
    deploy:
      replicas: 3
    environment:
      - REDIS_URL=redis://redis:6379

  frontend:
    deploy:
      replicas: 2

  redis:
    image: redis:7-alpine
    command: redis-server --appendonly yes
    volumes:
      - redis_data:/data
```

### Database Scaling
```yaml
# Read replicas
services:
  postgres-read:
    image: postgres:15-alpine
    environment:
      POSTGRES_DB: insight_dashboard
    command: |
      bash -c "
      echo 'standby_mode = on' >> /var/lib/postgresql/data/recovery.conf
      echo 'primary_conninfo = \"host=postgres port=5432 user=postgres\"' >> /var/lib/postgresql/data/recovery.conf
      postgres
      "
```

## Backup and Recovery

### Database Backup
```bash
# Automated backup script
#!/bin/bash
BACKUP_DIR="/backups"
DATE=$(date +%Y%m%d_%H%M%S)

pg_dump -h postgres -U postgres insight_dashboard > $BACKUP_DIR/backup_$DATE.sql

# Keep only last 7 days
find $BACKUP_DIR -name "backup_*.sql" -mtime +7 -delete
```

### File Backup
```bash
# Backup uploads
tar -czf uploads_backup_$DATE.tar.gz backend/uploads/
```

## Troubleshooting

### Common Issues

1. **Database Connection Failed**
```bash
# Check database status
docker-compose logs postgres

# Test connection
docker-compose exec backend npm run migrate
```

2. **Frontend Build Fails**
```bash
# Clear cache and rebuild
cd frontend
rm -rf node_modules package-lock.json
npm install
npm run build
```

3. **OpenAI API Errors**
```bash
# Check API key
curl -H "Authorization: Bearer $OPENAI_API_KEY" https://api.openai.com/v1/models
```

### Performance Optimization

1. **Database Indexing**
```sql
-- Add indexes for better performance
CREATE INDEX idx_dashboards_user_id ON dashboards(user_id);
CREATE INDEX idx_charts_dashboard_id ON charts(dashboard_id);
CREATE INDEX idx_ai_insights_dashboard_id ON ai_insights(dashboard_id);
```

2. **Caching**
```javascript
// Redis caching example
const redis = require('redis');
const client = redis.createClient(process.env.REDIS_URL);

// Cache dashboard data
const cacheKey = `dashboard:${dashboardId}`;
const cached = await client.get(cacheKey);
if (cached) {
  return JSON.parse(cached);
}
```

## Support

For issues and questions:
- Check the logs: `docker-compose logs -f`
- Review the documentation in README.md
- Create an issue in the repository

