# Inventory Management System

Track stock, manage products and suppliers, and review inventory changes from a React dashboard. The Express API stores data in MongoDB and checks permissions for each role.

## 🔑 Login Credentials

Anyone can try this personal project. Choose a role below and sign in with the listed email and password. No registration is required.

| Role | Gmail address | Password | What to try |
| --- | --- | --- | --- |
| Admin | `admin123@gmail.com` | `admin@123` | View demo accounts and manage sample inventory |
| Manager | `manager@gmail.com` | `manager@123` | Add products, edit categories and manage suppliers |
| User (Staff) | `staff@gmail.com` | `staff@123` | View products and update stock |

These accounts share sample inventory. You can explore the controls, but demo users cannot change passwords, edit profiles or manage accounts. The demo Admin can view demo accounts and their public activity.

**The shared inventory resets daily at midnight India time.** Changes by all users, including private administrators, are temporary. Use sample data only. GitHub may start the scheduled job a little late.

## 🚀 Features

- **Dashboard and reports** show inventory statistics and charts.
- **Product management** lets you organize products by category and maintain supplier details.
- **Stock tracking** lets you update quantities and review movements in Inventory Logs.
- **Role-based access** protects API routes with JWT authentication and separate permissions for Admin, Manager and Staff.
- **User Management** lets Admins create accounts, reset passwords and review account activity.
- **Profile settings** let users edit their details and change their passwords.
- **Responsive layouts** adapt the interface to desktop and mobile screens.

## 🏗️ Project Structure

```text
inventory-management-system/
├── client/
│   ├── src/
│   │   ├── components/    # Reusable UI elements
│   │   ├── contexts/      # Shared React state
│   │   ├── pages/         # Dashboard, products, reports and other screens
│   │   ├── services/      # API client
│   │   ├── utils/         # Frontend helpers
│   │   ├── App.jsx        # Application routes
│   │   └── main.jsx       # React entry point
│   └── package.json
├── server/
│   ├── src/
│   │   ├── config/        # Database connection
│   │   ├── controllers/   # Request handlers
│   │   ├── middleware/    # Authentication and permission checks
│   │   ├── models/        # Mongoose schemas
│   │   ├── routes/        # API endpoints
│   │   ├── utils/         # Backend helpers
│   │   ├── bootstrap.js   # First Admin setup
│   │   └── server.js      # Express entry point
│   └── package.json
└── README.md
```

## Run locally

To run your own copy, install Node.js and npm and start MongoDB locally or use MongoDB Atlas. The shared accounts above are specific to the original database. Skip cloning if you already have the project.

```sh
git clone https://github.com/vikaspareek-vp/inventory-management-system.git
cd inventory-management-system
```

### 1. Configure the API

```sh
cd server
npm install
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Stock updates and their history entries commit together in a MongoDB transaction. Use MongoDB Atlas or a local replica set. A standalone MongoDB server cannot run stock updates. For local development, start MongoDB with `--replSet rs0` and run `rs.initiate()` once in `mongosh` for a new replica set.

Create `server/.env` and replace the JWT secret placeholder with the value printed above. For Atlas, replace the local MongoDB URI with your connection string.

```dotenv
PORT=5000
CLIENT_URL=http://localhost:3000
MONGODB_URI=mongodb://127.0.0.1:27017/ims_demo?replicaSet=rs0
JWT_SECRET=replace_with_generated_value
NODE_ENV=development
```

Keep both environment files out of version control.

### 2. Create the first Admin and start the API

From `server/`, run the following command **only if the database has no Admin**. Save the temporary password printed in the terminal. It appears once.

```sh
node src/bootstrap.js owner@example.com "Project Owner"
```

If an Admin already exists, skip the bootstrap command. Start the API in the same terminal. When you first sign in to the web app with a temporary password, you will be prompted to change it.

#### Optional shared demo setup

Keep your owner Admin private. For an existing demo database with a separate owner and three active shared accounts, run this once from `server/` using the corresponding emails in order. Verify the database and sign in as the owner first.

```sh
node src/configureDemo.js owner@example.org demo-admin@example.org demo-manager@example.org demo-staff@example.org
```

The setup checks all four roles in a MongoDB transaction, marks the three shared accounts as demos, clears their first-login password prompts and ends their existing sessions. It preserves passwords and leaves other accounts unchanged. Running it again with the same configuration leaves sessions intact. Never publish the owner credentials. Keep real inventory out of this database.

```sh
npm run dev
```

### 3. Start the web app

Create `client/.env` with the API base URL, including `/api`.

```dotenv
VITE_API_URL=http://localhost:5000/api
```

In a second terminal, start from the project root.

```sh
cd client
npm install
npm run dev
```

Open [the web app](http://localhost:3000). If Vite starts on a different port, update `CLIENT_URL` in `server/.env` to match and restart the API.

## Try a stock update

As Manager, create a product and note its starting quantity. Sign in as Staff and add five units. Check that the product quantity increased by five and review the movement in **Inventory Logs**. Admins can review account activity separately in **User Management**.

## Daily demo reset

The public demo starts with 40 active electronics products, 8 categories and 10 fictional suppliers. Of those products, 28 are in stock, 8 are low and 4 are out of stock. The archive contains another 5 products, 2 categories and 2 suppliers. Each reset generates 190 dated movements for the past 30 days and 54 inventory activity entries. The dashboard and reports calculate values from those records.

The reset replaces the complete contents of `products`, `categories`, `suppliers`, `inventorylogs` and `activities` in one transaction. User accounts, passwords, roles and account history stay intact. See `server/src/data/sampleInventory.js` for the catalog and `server/src/data/buildDemo.js` for the stock history.

Only use a dedicated demo database. After configuring one active demo account per role, the following one-time command from `server/` writes a private MongoDB Extended JSON backup outside the repository and immediately replaces the five collections. Use an existing private directory. Never commit the backup.

```sh
node src/resetDemo.js --activate /absolute/path/to/private-backup-directory
```

GitHub Actions runs **Restore demo inventory** at 18:30 UTC. The workflow requests a short-lived GitHub identity token. Render checks the signature, issuer, audience, repository, owner, workflow, branch and event before accepting the request. MongoDB credentials stay on Render. The database also needs the activation record in `demo_reset_state`. A fork cannot reset this deployment.

- A push that changes the workflow checks connectivity without replacing data.
- To restore the sample immediately, use **Actions → Restore demo inventory → Run workflow** on `main`. A manual run replaces the shared inventory even if it already reset today.
- To pause resets, disable the workflow in Actions or set `enabled` to `false` on the `inventory` record in `demo_reset_state`. Check Actions for missed runs after long periods of repository inactivity.
- For a different deployment, update the workflow API host and repository ID and the identity checks in `server/src/routes/demoReset.js` together.

## Archive and restore

Managers and admins can archive and restore products, categories and suppliers. Use the **Archived** tab to see who archived a record and when. Records created before this feature are active by default.

- Products must have zero stock to be archived. Restore a product before editing it or changing its stock. Archived products stay in inventory history and leave active stock counts and alerts.
- Archived categories and suppliers remain visible on existing products. New assignments require an active record.
- Only admins can permanently delete archived records. Inventory history blocks product deletion. Any product, including an archived one, blocks deletion of its category and supplier.

To test these rules and rollback, set `MONGODB_TEST_URI` to a dedicated test replica set and run `node --test` from `server/`. The stock, archive, demo account and reset integration suites create and drop temporary databases. They skip if the variable is unset.

## API reference

### Authentication

Login counts failed attempts in two 15-minute windows. After five failures for one email and IP address, or 30 failures across an IP address, the next attempt starts a 15-minute block. A successful sign-in clears the matching email and IP counter only. Visitors using the same demo account from other IP addresses can still sign in.

Blocked requests return HTTP 429 with `code: LOGIN_RATE_LIMITED`, a readable message, and seconds remaining in both `Retry-After` and `retryAfter`. Retrying during a block does not extend it. The API stores keyed digests and expiring counters in MongoDB's `login_attempts` collection, which is independent of inventory resets.

The API initializes the unique and expiry indexes before listening. Outside Render it uses the direct connection IP. On Render, `src/config/renderProxy.js` checks the end of the forwarded address list. For the observed public route, the last three entries must be a unicast visitor, an address in [Cloudflare's published networks](https://www.cloudflare.com/ips/) and a private IPv4 hop. Earlier entries are ignored. If present, `CF-Connecting-IP` must agree with the visitor address. Other chains use Express's shorter trust rule, which stops at the private hop if one is present.

This assumes the immediate local or private peer is trusted and Render controls the end of the forwarded chain. Keep untrusted services off the API's [private network](https://render.com/docs/private-network). Private address ranges alone cannot establish ownership. Visitors sharing a public IP still share the IP counter.

To troubleshoot login limits, temporarily set `LOGIN_DIAGNOSTICS=true` on the API service and filter the server logs for `LOGIN_DIAGNOSTIC`. Compare `clientId` (IP counter) and `accountIpId` (email and IP counter) across requests from the same account and network. Each entry includes the Render request ID when available, proxy count, HTTP status, retry delay in seconds and timestamp. The IDs are shortened keyed digests. Remove the setting or set it to `false` after testing. Diagnostics are off by default.

For the three-address route, verify that `clientId` matches the unicast entry in `forwardedIds` and stays the same when only the Cloudflare or private address rotates. If it matches the private entry, review the ingress configuration before changing trust rules.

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

Product, category and supplier lists return active records by default. Append `?archived=true` to list archived records. Each archived record includes a `deleteBlocked` reason or `null`.

### Products

```text
GET    /api/products
GET    /api/products/:id
POST   /api/products
PATCH  /api/products/:id
PATCH  /api/products/:id/archive
PATCH  /api/products/:id/restore
DELETE /api/products/:id
PUT    /api/products/:id/stock
```

### Categories

```text
GET    /api/categories
POST   /api/categories
PUT    /api/categories/:id
PATCH  /api/categories/:id/archive
PATCH  /api/categories/:id/restore
DELETE /api/categories/:id
```

### Suppliers

```text
GET    /api/suppliers
POST   /api/suppliers
PUT    /api/suppliers/:id
PATCH  /api/suppliers/:id/archive
PATCH  /api/suppliers/:id/restore
DELETE /api/suppliers/:id
```

### Inventory

```text
GET    /api/inventory/logs
GET    /api/inventory/report
```

## Production build

Set `CLIENT_URL` on the backend before deploying. The API requires one HTTP or HTTPS frontend origin without a path or wildcard. Browser access uses this exact origin. The frontend's `VITE_API_URL` points in the opposite direction and includes `/api`.

| Service | Variable | Demo value |
| --- | --- | --- |
| Render backend | `CLIENT_URL` | `https://inventory-management-system-seven-black.vercel.app` |
| Vercel frontend | `VITE_API_URL` | `https://inventory-management-system-hymj.onrender.com/api` |

Run `npm run build` in `client/` to generate `client/dist/`. Set `VITE_API_URL` to the deployed API URL before building. Use a separate production database, a fresh JWT secret and unique account passwords.

## Tech stack

- **Client** uses React, Vite, Tailwind CSS, Axios and Recharts.
- **API** uses Node.js, Express, JWT and bcryptjs.
- **Database** uses MongoDB with Mongoose.

Built by **Vikas Pareek**.
