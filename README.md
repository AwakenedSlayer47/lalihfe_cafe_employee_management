# Miku's Cafe — People Desk

A cozy, teal-themed employee and personnel records app for a fictional cafe. This project uses Node.js, Express, MongoDB, Mongoose, EJS, and a responsive custom CSS interface. Deployment is intentionally left for a later step.

## Features

- Session-based login and logout, with sessions stored in MongoDB.
- Admin and Staff roles. Admins can add/delete employee records and manage Admin accounts. Staff can view and edit employee records but cannot add or delete them.
- Employee CRUD with server-side validation, duplicate-ID checks, confirmation before deletion, and clear feedback.
- Employee IDs are generated from existing records in the `MC-001` sequence. A linked Staff account is created automatically for each new employee; its username is the employee ID and can be changed by them in the `My Accounts` tab.
- A generated temporary password uses the employee's first four letters and numeric ID suffix (for example, `jose004`). The Admin sees it once, and the Staff member must change it at first sign-in.
- Staff can clock in and out while their employee profile is Active. Each account can have only one open shift; Admins can review recent attendance and shift durations. Shift lengths use hours/minutes, and Staff see today's total above their attendance history using the configured `TZ` (Asia/Manila on Render).
- Staff can change their own username from **My account**. Employee IDs are shown to Admins but hidden from Staff in team lists, profiles, edit forms, and search results.
- Admins see each account's linked employee name and username on the **Staff accounts** page.
- Search by employee name, ID, or job title; department and employment-status filters; dashboard counts.
- Related `Employee` and `Department` collections. Employee listings and the dashboard populate department names; employee profile pages also show related department details.
- Employee email and phone are encrypted at rest using AES-256-GCM. Passwords are bcrypt-hashed with 12 salt rounds and are never decrypted.
- Fictional seed records and initial admin setup.

## Collections

- `employees`: employee ID, name, job title, department reference, employment status, start date, and AES-GCM ciphertext for contact details.
- `departments`: cafe team name and description. Employees reference a department with a Mongoose ObjectId.
- `useraccounts`: unique username, bcrypt password hash, `admin`/`staff` role, first-login password-change flag, and optional employee reference.
- `attendances`: employee reference, clock-in and optional clock-out timestamps.
- `sessions`: persistent Express session data managed by `connect-mongo`.

## Local setup

1. Install Node.js and MongoDB, start MongoDB locally, then install dependencies:

   ```sh
   npm install
   ```

2. Copy `.env.example` to `.env`. Set a long random `SESSION_SECRET`, a 64-character hexadecimal `FIELD_ENCRYPTION_KEY`, and a bootstrap admin username/password (at least 10 characters).

   Generate values with Node.js:

   ```sh
   node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```

   Use the first value for `SESSION_SECRET` and the second for `FIELD_ENCRYPTION_KEY`. Keep `.env` private and never commit secrets. Losing or changing the field-encryption key means previously encrypted contact details cannot be decrypted.

3. Add the fictional departments, sample employees, and initial admin:

   ```sh
   npm run seed
   ```

4. Start the app and visit `http://localhost:3000`:

   ```sh
   npm start
   ```

The initial admin credentials are the values in your local `.env`. Sign in as Admin to create additional Admin accounts from **Staff accounts**. Staff accounts are created automatically when an Admin adds an employee.

The seed includes Julius Asar, Adolf Addidas, Napoleon Bonakid, and Joseph Joestar, and creates or links their Staff accounts. It preserves existing employee details and passwords, and prints temporary credentials only for accounts it newly creates. For a newly added employee, one-time credentials are shown on that employee's profile immediately after creation. Store/share temporary passwords privately.

If the admin account has not been created yet, run `npm run seed`. If it already exists and its password differs from `BOOTSTRAP_ADMIN_PASSWORD`, run `npm run admin:reset` to set the configured bootstrap username/password and restore the Admin role. These commands connect to the database selected by `MONGODB_URI`; keep that URI and the `.env` file private.

Run the focused automated tests with:

```sh
npm test
```

## Test roles

- **Admin:** configured through `BOOTSTRAP_ADMIN_USERNAME` and `BOOTSTRAP_ADMIN_PASSWORD`; can manage accounts and delete employee records.
- **Staff:** created automatically with an employee record; can change their own username, browse/search/edit employee records without seeing Employee IDs, and manage their own clock-in/clock-out. They cannot add/delete employees or access Admin account management. They must replace their initial password on first login.

## Deployment

Deployment is not configured yet. For the later deployment step, configure `MONGODB_URI` with MongoDB Atlas and set `SESSION_SECRET`, `FIELD_ENCRYPTION_KEY`, and bootstrap admin credentials as host environment variables. Enable HTTPS; production cookies are marked `secure`, `httpOnly`, and `sameSite=lax`. The deployed URL will be added here after hosting is completed.
