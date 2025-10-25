# InsightDashboard

AI-Powered Data Visualization and Summarization Dashboard

## Overview

InsightDashboard is a comprehensive data visualization platform that combines interactive dashboards with AI-driven insights. Users can upload data, create interactive charts, and get AI-generated summaries and natural language querying capabilities.

## Features

### MVP Features
- **Data Ingestion**: CSV upload, database connectors, API data feeds
- **Interactive Dashboards**: Multiple chart types (bar, line, pie, scatter)
- **AI-Driven Insights**: Auto-generated textual summaries of metrics, trends, and anomalies
- **Natural Language Querying**: Ask questions about your data and get visual answers
- **Filtering & Drill-down**: Interactive chart filtering and exploration
- **Export & Sharing**: PDF/CSV export and dashboard sharing
- **Real-time Updates**: Live data updates and streaming

### Tech Stack
- **Frontend**: React with TypeScript, Chart.js for visualizations
- **Backend**: Node.js with Express, REST APIs
- **Database**: PostgreSQL with TimescaleDB for time-series data
- **AI Integration**: OpenAI GPT-4 API for summarization and natural language processing
- **Containerization**: Docker with Docker Compose
- **Infrastructure**: Microservices architecture ready for Kubernetes

## Quick Start

### Prerequisites
- Node.js 18+ 
- Docker and Docker Compose
- PostgreSQL (or use Docker)

### Installation

1. Clone the repository
```bash
git clone <repository-url>
cd InsightDashboard
```

2. Install dependencies
```bash
npm run install-all
```

3. Set up environment variables
```bash
cp backend/.env.example backend/.env
# Edit backend/.env with your configuration
```

4. Start the application
```bash
# Development mode
npm run dev

# Or with Docker
npm run docker:up
```

### Environment Variables

Create `backend/.env` with:
```
DATABASE_URL=postgresql://username:password@localhost:5432/insight_dashboard
OPENAI_API_KEY=your_openai_api_key
JWT_SECRET=your_jwt_secret
PORT=5000
```

## Architecture

### Microservices Structure
- **Data Ingestion Service**: Handles CSV uploads and data parsing
- **Analytics Engine**: Runs aggregations, forecasts, anomaly detection
- **AI Service**: Manages GPT-4 calls for natural language queries/summaries
- **Web/API Server**: Serves frontend and API endpoints
- **Authentication Service**: Handles user authentication and authorization

### Database Schema
- Users and authentication
- Data sources and connections
- Dashboard configurations
- Chart definitions and data
- AI-generated insights and summaries

## API Documentation

### Data Sources
- `POST /api/data-sources/upload` - Upload CSV data
- `GET /api/data-sources` - List data sources
- `GET /api/data-sources/:id/data` - Get data from source

### Dashboards
- `GET /api/dashboards` - List user dashboards
- `POST /api/dashboards` - Create new dashboard
- `PUT /api/dashboards/:id` - Update dashboard
- `DELETE /api/dashboards/:id` - Delete dashboard

### AI Features
- `POST /api/ai/summarize` - Generate chart summary
- `POST /api/ai/query` - Natural language data query
- `GET /api/ai/insights/:dashboardId` - Get dashboard insights

## Development

### Project Structure
```
InsightDashboard/
├── frontend/          # React TypeScript frontend
├── backend/           # Node.js Express backend
├── docker-compose.yml # Docker configuration
├── docs/             # Documentation
└── scripts/          # Deployment scripts
```

### Running Tests
```bash
# Backend tests
cd backend && npm test

# Frontend tests
cd frontend && npm test
```

## Deployment

### Docker Deployment
```bash
docker-compose up -d
```

### Production Deployment
The application is designed for Kubernetes deployment with:
- Helm charts for configuration
- Service mesh (Istio) for traffic management
- Prometheus + Grafana for monitoring
- ELK stack for logging

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests
5. Submit a pull request

## License

MIT License - see LICENSE file for details

