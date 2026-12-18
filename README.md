# ClearLedger – Personal Finance & Expense Tracker

ClearLedger is a personal finance management web application designed to help users organise their financial records, track income and expenses, monitor their balance, and manage monthly budgets.

The application provides a centralised dashboard where users can view financial summaries, analyse spending patterns, manage transactions, and monitor their budgets.

## Features

### User Authentication
- User registration and login.
- Secure password hashing.
- JWT-based session authentication.
- Protected application routes.

### Income & Expense Management
- Add income and expense transactions.
- Edit existing transactions.
- Delete transactions.
- Categorise financial records.
- Add transaction descriptions and dates.

### Financial Dashboard
- View total income.
- View total expenses.
- Calculate net balance.
- Monitor savings rate.
- View recent transactions.
- Analyse monthly cash flow.

### Budget Management
- Create monthly spending limits.
- Set budgets for different categories.
- Monitor budget usage.
- Track remaining budget amounts.

### Transaction Management
- View transaction history.
- Search and filter transactions.
- Sort financial records.
- Export transaction records as CSV files.

### Additional Features
- Multiple country and currency settings.
- Category-wise spending analysis.
- Administrator dashboard.
- User account management.
- Financial statistics.

## Technologies Used

| Technology | Purpose |
|---|---|
| React 19 | Frontend user interface |
| TypeScript | Type-safe development |
| Node.js | Backend runtime |
| Express.js | Backend API framework |
| SQLite | Relational database |
| Tailwind CSS | User interface styling |
| Vite | Development and build tool |
| Lucide React | Icons |
| Motion | UI animations |
| JWT | Authentication sessions |
| Git & GitHub | Version control |

## Project Structure

```text
ClearLedger/
│
├── expense-tracker/              # Separate Python implementation
│   ├── static/
│   │   ├── admin.html
│   │   ├── admin.js
│   │   ├── app.js
│   │   ├── auth.js
│   │   ├── index.html
│   │   ├── login.html
│   │   ├── register.html
│   │   └── style.css
│   ├── main.py
│   ├── requirements.txt
│   └── .gitignore
│
├── server/
│   ├── auth.ts
│   └── db.ts
│
├── src/
│   ├── components/
│   │   ├── AdminPanel.tsx
│   │   ├── AuthScreen.tsx
│   │   ├── BudgetPanel.tsx
│   │   ├── CashFlowChart.tsx
│   │   ├── CategoryBreakdownPanel.tsx
│   │   ├── TransactionModal.tsx
│   │   └── TransactionTable.tsx
│   │
│   ├── lib/
│   │   ├── api.ts
│   │   ├── currencies.ts
│   │   └── format.ts
│   │
│   ├── App.tsx
│   ├── index.css
│   ├── main.tsx
│   └── types.ts
│
├── .env.example
├── .gitignore
├── index.html
├── metadata.json
├── package.json
├── package-lock.json
├── README.md
├── server.ts
├── tsconfig.json
└── vite.config.ts
```

## Application Architecture

ClearLedger follows a client-server architecture.

**Frontend:** React and TypeScript handle the user interface, forms, dashboard, charts, and transaction management.

**Backend:** Node.js and Express handle API requests, application logic, authentication, and validation.

**Database:** SQLite stores user accounts, transactions, budgets, and application data.

The frontend communicates with the backend through HTTP API requests. The backend processes requests and interacts with the database before returning responses to the frontend.

## Database

ClearLedger uses SQLite as its relational database.

The main database tables include:

| Table | Purpose |
|---|---|
| users | Stores user account information |
| transactions | Stores income and expense records |
| budgets | Stores user budget limits |
| app_meta | Stores application metadata |

Transactions and budgets are associated with their respective users to maintain user-level data separation.

## API Functionality

The backend provides REST API endpoints for application operations.

| HTTP Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/health` | Check server status |
| POST | `/api/register` | Register a user |
| POST | `/api/login` | Authenticate a user |
| POST | `/api/logout` | Log out |
| GET | `/api/me` | Retrieve current user |
| GET | `/api/transactions` | Retrieve transactions |
| POST | `/api/transactions` | Add a transaction |
| PUT | `/api/transactions/:id` | Update a transaction |
| DELETE | `/api/transactions/:id` | Delete a transaction |
| GET | `/api/budgets` | Retrieve budgets |
| POST | `/api/budgets` | Create or update a budget |
| DELETE | `/api/budgets/:id` | Delete a budget |
| GET | `/api/export/csv` | Export transactions |

Additional endpoints support currency settings and administrator operations.

## Security

The application includes several security measures:

- Password hashing using Node.js scrypt.
- JWT-based authentication.
- HTTP-only session cookies.
- Authentication middleware for protected API routes.
- Administrator access control.
- Input validation.
- User-level data access restrictions.
- Environment variables for sensitive configuration.
- CSRF-related request checks.

## Installation and Setup

### Prerequisites

- Node.js
- npm
- Git
- Visual Studio Code (recommended)

### 1. Clone the Repository

```bash
git clone https://github.com/aayushguragain2-byte/Expense-Tracker.git
```

### 2. Navigate to the Project Directory

```bash
cd Expense-Tracker
```

### 3. Install Dependencies

```bash
npm install
```

### 4. Configure Environment Variables

Create a local `.env` file using `.env.example` as a reference.

```bash
cp .env.example .env
```

Update the environment variables with your own local configuration.

Never commit your actual `.env` file or expose private credentials.

### 5. Start the Development Server

```bash
npm run dev
```

### 6. Open the Application

Visit the following address in your browser:

```text
http://localhost:3000
```

## Available Scripts

| Command | Description |
|---|---|
| `npm install` | Install project dependencies |
| `npm run dev` | Start the development server |
| `npm run build` | Build the frontend for production |
| `npm run preview` | Preview the production frontend build |
| `npm run lint` | Run TypeScript checks |
| `npm start` | Run the configured start script |

## Project Objectives

- Develop a practical personal finance management system.
- Understand frontend and backend integration.
- Implement REST API communication.
- Work with relational database concepts.
- Understand authentication and authorization.
- Practise CRUD operations.
- Improve software development and debugging skills.

## Future Improvements

Potential improvements include:

- Automated testing.
- Improved mobile responsiveness.
- Advanced financial reports.
- More detailed spending analytics.
- Additional security improvements.
- Cloud deployment.
- AI-powered financial insights.

## Project Status

**Status:** Under Development

This project is being developed and improved as part of my software development learning journey.

## Author

**Aayush Guragain**

GitHub: [@aayushguragain2-byte](https://github.com/aayushguragain2-byte)

Repository: [ClearLedger – Expense Tracker](https://github.com/aayushguragain2-byte/Expense-Tracker)