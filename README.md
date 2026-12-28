# 📦 Inventory Management System

A full-stack **Inventory Management System** built with the **MERN stack** for managing products, categories, suppliers, and inventory efficiently.

## 🚀 Features

* 🔐 JWT-based authentication
* 👥 Admin, Manager and Staff roles
* 📦 Product management
* 🏷️ Category management
* 🚚 Supplier management
* 📊 Inventory management
* 📈 Dashboard and reports
* 👤 Profile management
* 🔑 Change password
* 🔒 Protected API routes
* 📱 Responsive user interface
* 📊 Inventory charts and statistics

## 🛠️ Tech Stack

### Frontend

* React.js
* Vite
* Tailwind CSS
* React Router DOM
* Axios
* Recharts
* React Icons
* React Hot Toast

### Backend

* Node.js
* Express.js
* MongoDB
* Mongoose
* JWT
* bcryptjs
* Express Validator
* CORS
* dotenv

## 🏗️ Project Structure

```text
InventoryManagement/
│
├── client/
│   ├── src/
│   │   ├── components/
│   │   ├── contexts/
│   │   ├── pages/
│   │   ├── services/
│   │   └── App.jsx
│   │
│   ├── package.json
│   └── vite.config.js
│
├── server/
│   ├── src/
│   │   ├── config/
│   │   ├── controllers/
│   │   ├── middleware/
│   │   ├── models/
│   │   ├── routes/
│   │   ├── utils/
│   │   └── server.js
│   │
│   └── package.json
│
└── README.md
```

## 🔄 Application Architecture

```text
┌─────────────────────┐
│   React + Vite      │
│    Frontend         │
└──────────┬──────────┘
           │
         Axios
           │
           ▼
┌─────────────────────┐
│   Express.js API    │
│      Backend        │
└──────────┬──────────┘
           │
        Mongoose
           │
           ▼
┌─────────────────────┐
│      MongoDB        │
│      Database       │
└─────────────────────┘
```

## 👥 User Roles

### First sign-in

Public registration is closed. Existing accounts retain their roles. Review existing Admin accounts before deployment. Everyone must sign in again after upgrading.

Only when no Admin exists, run the following from the server directory with the application database configured. Replace the example email and name.

    node src/bootstrap.js owner@example.com "Owner Name"

The command prints a temporary password once. Change it at first sign-in, then sign in again. Use **User Management** to create Manager and Staff accounts and issue temporary passwords privately. Edits, resets and status changes invalidate existing sessions. Deleted accounts cannot be restored and their emails remain reserved. Account activity stays available under User Management. Stock movements stay in Inventory Logs.

### Admin

Admins can:

* Manage products
* Manage categories
* Manage suppliers
* Manage inventory
* Update stock
* Access administrative functionality

### Manager

Managers can create and edit products, manage categories and suppliers, update stock and view reports. Only Admins can delete products or manage accounts.

### Staff

Staff users can:

* Access inventory
* Update stock
* Perform permitted inventory operations

## 🔐 Authentication & Security

The application uses:

* JWT for authentication
* bcrypt for password hashing
* Protected API routes
* Role-based authorization
* Axios interceptors for authentication tokens
* Environment variables for sensitive configuration

## 🔌 API Endpoints

### Authentication

```text
GET    /api/auth/users
POST   /api/auth/users
PATCH  /api/auth/users/:id
GET    /api/auth/users/history
POST   /api/auth/login
GET    /api/auth/me
PUT    /api/auth/profile
PUT    /api/auth/change-password
```

### Products

```text
GET    /api/products
GET    /api/products/:id
POST   /api/products
PUT    /api/products/:id
DELETE /api/products/:id
PUT    /api/products/:id/stock
```

### Categories

```text
GET    /api/categories
POST   /api/categories
PUT    /api/categories/:id
DELETE /api/categories/:id
```

### Suppliers

```text
GET    /api/suppliers
POST   /api/suppliers
PUT    /api/suppliers/:id
DELETE /api/suppliers/:id
```

### Inventory

```text
GET    /api/inventory
```

## ⚙️ Local Setup

### 1. Clone the repository

```bash
git gh repo clone vikaspareek-vp/inventory-management-system
cd InventoryManagement
```

### 2. Backend Setup

```bash
cd server
npm install
```

Create a `.env` file inside the `server` folder:

```env
PORT=5000
MONGODB_URI=your_mongodb_connection_string
JWT_SECRET=your_jwt_secret
NODE_ENV=development
```

Start the backend:

```bash
npm run dev
```

Backend:

```text
http://localhost:5000
```

### 3. Frontend Setup

Open another terminal:

```bash
cd client
npm install
```

Create a `.env` file inside the `client` folder:

```env
VITE_API_URL=http://localhost:5000/api
```

Start the frontend:

```bash
npm run dev
```

Frontend:

```text
http://localhost:5173
```

> ⚠️ Do not commit `.env` files or other sensitive credentials to GitHub.

## 🏗️ Production Build

To create a production build:

```bash
cd client
npm run build
```

The production files will be generated in:

```text
client/dist
```

## ☁️ Deployment

The application can be deployed using:

* **Frontend:** Vercel
* **Backend:** Render
* **Database:** MongoDB Atlas

Production architecture:

```text
User
  │
  ▼
Vercel
React + Vite
  │
  │ HTTPS
  ▼
Render
Node + Express
  │
  ▼
MongoDB Atlas
```

## 📌 Future Improvements

* Inventory transaction history
* Advanced search and filtering
* Pagination
* Product image upload
* Export reports to Excel/PDF
* Email notifications
* Automated testing
* Advanced inventory analytics

## 👨‍💻 Author

**Vikas Pareek**

MERN Stack Developer

---

⭐ **If you find this project useful, consider giving the repository a star!**
  