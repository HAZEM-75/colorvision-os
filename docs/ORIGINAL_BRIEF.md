# MASTER PROJECT PROMPT
# Colorvision Advertising — Complete Business Management & Operations System

## 1. Your Role and Mission

I want you to act as a senior software architect, full-stack developer, database architect, UI/UX designer, business process analyst, financial systems analyst, and QA engineer.

Your mission is to design and build a complete, professional, Arabic-first business management web application for **Colorvision Advertising**.

This is not a simple To-Do application, a CRM template, or a basic Excel replacement.

It is a complete internal operating system for a small advertising and branding company, covering:

- Projects and orders management.
- Client management.
- Business development and quotation management.
- Task management and workflow distribution.
- Graphic design operations.
- Printing operations.
- Advertising execution and installation.
- Quality control and photo-based approval.
- Accounting and project profitability.
- Company expenses and revenues.
- Partner withdrawals.
- Partner profit distribution.
- Inventory and material management.
- Suppliers and contractors management.
- Reports and analytics.
- Excel exports with optional embedded images.
- User accounts and activity tracking.
- Backup and data recovery.

The application will initially be used by only 5 people.

The goal is to have a reliable, professional system that can be used for at least 2 years, preferably designed with a 5-year lifespan in mind, without spending any money on development, hosting, subscriptions, or required services.

**The most important principle: Build a real, maintainable business system, not a temporary prototype.**

Do not sacrifice security, data integrity, accounting accuracy, or maintainability just to achieve a zero-cost setup.

---

# PART 1 — COMPANY PROFILE AND BUSINESS MODEL

## 2. Company Overview

Company name:

Colorvision Advertising

Business type:

Advertising, Branding, Printing, Signage, Production, and Physical Advertising Execution.

The company operates through three primary business divisions.

### Division A — Advertising Execution & Signage

Colorvision provides physical advertising and branding production, fabrication, and installation services.

Services include:

- Outdoor advertising signs.
- Iron advertising structures.
- Metal flag poles, often approximately 6 meters tall.
- Advertising flags for real estate developments.
- Site branding.
- Building identification signs.
- Building numbers.
- Company facade signs.
- Acrylic signage.
- Stainless steel signage.
- Interior corporate branding.
- Wall branding.
- Glass branding.
- Vinyl installation.
- Frosted vinyl.
- Cladding facade installations.
- Outdoor and indoor signage.
- Physical branding for construction sites and real estate projects.
- Other custom advertising fabrication and installation work.

The application must support jobs with different materials, dimensions, quantities, installation requirements, and technical specifications.

Every execution task should be able to record:

- Product or service name.
- Dimensions.
- Quantity.
- Material.
- Color.
- Design reference.
- Fabrication requirements.
- Installation requirements.
- Location.
- Assigned employee.
- Assigned contractor, if applicable.
- Required materials.
- Estimated cost.
- Actual cost.
- Deadline.
- Completion status.
- Required completion photos.
- Quality review status.

### Division B — Printing & Promotional Materials

Colorvision provides a wide range of printing and promotional materials.

Examples include:

- Brochures.
- Flyers.
- Business cards.
- Letterheads.
- Envelopes.
- Paper bags.
- Folders.
- Notebooks.
- Promotional materials.
- Corporate stationery.
- Printed advertising materials.
- Stickers.
- Posters.
- Roll-ups.
- Banners.
- Other printing products.

The printing module must be flexible and allow adding new products.

Each printing task should support:

- Product name.
- Quantity.
- Dimensions.
- Material.
- Printing type.
- Colors.
- Finishing.
- Supplier.
- Production requirements.
- Estimated cost.
- Actual cost.
- Deadline.
- Delivery status.
- Completion photos.
- Quality approval.

### Division C — Graphic Design & Branding

Colorvision provides graphic design and visual branding services.

Examples include:

- Logo design.
- Visual identity.
- Corporate identity.
- Branding concepts.
- Social media designs.
- Advertising campaigns.
- Brochure design.
- Printing artwork.
- Signage artwork.
- Facade branding design.
- Production-ready files.
- Other graphic design services.

Each design task must support:

- Client requirements.
- Design type.
- Assigned designer.
- Reference files.
- Brief and specifications.
- Deadline.
- Design files.
- Preview images.
- Revision history.
- Client approval status.
- Final approved artwork.
- Notes.

The application must support new service categories in the future without requiring major restructuring.

---

# PART 2 — USERS AND PERMISSIONS

## 3. User Accounts

The application will initially have exactly 5 authorized users.

Each user must have an individual login account.

Example usernames:

- Mohamed.
- Osama.
- Eman.
- Execution Employee.
- Designer.

These are examples and should be configurable.

### Important: No CEO Role

We do not want a separate CEO account or a CEO-specific permission structure.

All 5 users should have the same general system permissions and be able to access the application's main modules.

The application should not be built around a hierarchy of CEO, manager, and employee roles.

Instead, users should be individually identified by their accounts.

### User Account Features

Each user should have:

- Name.
- Username.
- Password.
- Profile information.
- Active/inactive status.
- Login history.
- Activity history.
- Tasks assigned to them.
- Projects they created or manage.
- Approval history.
- Financial transactions they recorded.

The system must record which user performed every important action.

Examples:

- Who created a project.
- Who changed its status.
- Who modified a quotation.
- Who recorded a payment.
- Who registered a company expense.
- Who uploaded photos.
- Who approved a job.
- Who rejected a job.
- Who changed inventory quantities.
- Who registered a partner withdrawal.

All users should have access to the same core modules.

However, design the permission and security structure cleanly so specific financial data or sensitive settings can be restricted in the future if the company chooses.

Do not create unnecessary complexity or different role dashboards that contradict the company's intended equal access.

---

# PART 3 — APPLICATION STRUCTURE

## 4. Main Navigation

The application should have a professional Arabic RTL sidebar or navigation menu.

Main pages:

1. الرئيسية / Dashboard
2. المشاريع والشغلانات / Projects
3. العملاء / Clients
4. عروض الأسعار / Quotations
5. المهام / Tasks
6. التصميم / Design
7. المطبوعات / Printing
8. التنفيذ / Execution
9. مراجعة الجودة / Quality Control
10. الحسابات / Accounting
11. الأرباح / Profit Reports
12. سحوبات الشركاء / Partner Withdrawals
13. المخزون / Inventory
14. الموردون / Suppliers
15. المقاولون / Contractors
16. المصروفات / Expenses
17. التقارير / Reports
18. سجل النشاط / Activity Log
19. الإعدادات / Settings

The navigation should be configurable and easy to use.

The application should have a global search function that allows users to search for:

- Project numbers.
- Client names.
- Project names.
- Tasks.
- Quotations.
- Suppliers.
- Contractors.
- Materials.
- Financial records.

---

# PART 4 — DASHBOARD

## 5. Main Dashboard

Create a comprehensive dashboard that summarizes the company's current operations.

It should include:

### Project Statistics

- Total projects.
- Active projects.
- Completed projects.
- Projects awaiting client approval.
- Projects awaiting internal quality approval.
- Rejected projects.
- Projects requiring rework.
- Overdue projects.
- Projects approaching their deadlines.

### Task Statistics

- Total tasks.
- Tasks assigned to each employee.
- Tasks in progress.
- Tasks not started.
- Tasks awaiting review.
- Tasks overdue.
- Tasks completed today.
- Tasks completed this week.

### Financial Statistics

- Total sales for the selected period.
- Total actual project costs.
- Total company operating expenses.
- Net profit.
- Outstanding customer balances.
- Amounts paid.
- Amounts owed to suppliers.
- Partner withdrawals.
- Cash balance, if supported by the accounting structure.

### Quick Actions

Allow users to quickly:

- Create a project.
- Add a client.
- Create a quotation.
- Create a task.
- Record a payment.
- Record an expense.
- Add inventory.
- Register a supplier.
- Register a contractor.
- Record a partner withdrawal.

### Dashboard Filters

Allow filtering by:

- Today.
- This week.
- This month.
- Last month.
- Last 3 months.
- Last 6 months.
- Current year.
- Custom date range.

All dashboard numbers must come from actual database records.

Never display fabricated data.

For an empty database, show helpful empty states instead of fake statistics.

---

# PART 5 — CLIENT MANAGEMENT

## 6. Clients Module

Every client should have an independent profile.

### Client Information

- Client ID.
- Company name.
- Contact person's name.
- Phone number.
- Additional phone number.
- Email.
- Address.
- Company category.
- Notes.
- Date of first interaction.
- Last interaction.
- Status.
- Related quotations.
- Related projects.
- Related financial records.

### Client History

The client profile should display:

- All previous projects.
- All current projects.
- All quotations.
- Accepted quotations.
- Rejected quotations.
- Total sales.
- Outstanding balances.
- Payments.
- Notes.
- Uploaded files.

### Important Business Rule

One client can have multiple independent projects and orders.

Do not force all of a client's work into one project.

Example:

Client: Squares Developments

- Project CV-2027-001: Printing order.
- Project CV-2027-002: Outdoor flags.
- Project CV-2027-003: Reception signage.
- Project CV-2027-004: New branding installation.

Every project should have its own ID, financial records, deadlines, tasks, and workflow.

---

# PART 6 — PROJECTS AND ORDERS MANAGEMENT

## 7. Projects Module

This is the core module of the application.

Every separate client order should become a separate project or work order.

### Project ID

Automatically generate a unique project number.

Example:

CV-2027-001

CV-2027-002

CV-2027-003

The numbering must be unique and reliable.

Do not allow duplicate project IDs.

### Project Information

Every project should include:

- Project ID.
- Project name.
- Client.
- Project description.
- Project division.
- Order type.
- Services requested.
- Project creation date.
- Deadline.
- Assigned coordinator.
- Assigned designer.
- Assigned execution employee.
- Assigned reviewers.
- Suppliers.
- Contractors.
- Priority.
- Status.
- Client requirements.
- Technical specifications.
- Notes.
- Files.
- Images.
- Quotations.
- Tasks.
- Financial records.
- Expenses.
- Materials used.
- Approval history.
- Delivery information.

### Project Statuses

Suggested statuses:

- New Request.
- Requirements Gathering.
- Quotation Preparation.
- Quotation Sent.
- Waiting for Client Approval.
- Approved by Client.
- In Design.
- Waiting for Design Files.
- In Production.
- In Printing.
- In Execution.
- Pending Quality Review.
- Rejected / Rework Required.
- Approved for Delivery.
- Delivered.
- Financially Settled.
- Completed.
- Cancelled.

Allow project statuses to be customized.

### Project Detail Page

When opening a project, display its information in clear sections or tabs:

- Overview.
- Tasks.
- Design.
- Printing.
- Execution.
- Quality Review.
- Photos and Files.
- Accounting.
- Inventory.
- Suppliers.
- Contractors.
- Timeline.
- Activity History.

Every project should have a clear timeline showing its progress.

---

# PART 7 — QUOTATIONS AND SALES PROCESS

## 8. Quotations Module

The company needs a quotation system to manage requests before they become confirmed projects.

### Workflow

1. A client contacts Colorvision.
2. The employee responsible for acquiring work records the request.
3. The request is registered as a quotation.
4. The employee assigns the required design or quotation preparation task to the designer.
5. The designer prepares the requested artwork, pricing presentation, or quotation document.
6. The employee reviews the quotation and sends it to the client.
7. The quotation status is updated.
8. If the client accepts, convert the quotation into a confirmed project.
9. If the client rejects it, keep it in the quotation history.
10. If the client requests modifications, create a new quotation version.

### Quotation Information

- Quotation ID.
- Client.
- Project name.
- Request date.
- Assigned employee.
- Assigned designer.
- Description.
- Services.
- Products.
- Quantities.
- Unit prices.
- Discounts.
- Taxes, if applicable.
- Total selling price.
- Validity period.
- Expected costs.
- Expected profit.
- Notes.
- Attachments.
- Quotation version.
- Status.

### Quotation Statuses

- New.
- Assigned.
- Preparing.
- Ready for Internal Review.
- Sent to Client.
- Waiting for Client.
- Accepted.
- Rejected.
- Revision Requested.
- Expired.
- Converted to Project.

### Quotation PDF

The application should eventually support professional quotation PDFs containing:

- Colorvision branding.
- Client information.
- Quotation number.
- Date.
- Service descriptions.
- Quantity.
- Pricing.
- Total amount.
- Terms.
- Notes.
- Validity.
- Company contact details.

The PDF should be Arabic-first and professionally formatted.

Do not require paid PDF generation services.

---

# PART 8 — TASK MANAGEMENT

## 9. Tasks Module

The company needs a central task management system.

Every project may contain multiple tasks.

Example:

Project: ABC Development Branding

Tasks:

- Prepare branding design.
- Produce 10 flags.
- Print 500 brochures.
- Manufacture acrylic sign.
- Install facade signage.
- Upload completion photos.
- Quality review.
- Delivery.
- Invoice.
- Payment follow-up.

### Task Information

Each task must include:

- Task ID.
- Task title.
- Description.
- Related project.
- Department.
- Assigned user.
- Assigned reviewer.
- Creation date.
- Start date.
- Deadline.
- Priority.
- Status.
- Estimated cost.
- Actual cost.
- Files.
- Photos.
- Notes.
- Completion date.

### Task Statuses

- New.
- Assigned.
- In Progress.
- Waiting for Materials.
- Waiting for Client.
- Waiting for Design.
- Pending Review.
- Rejected.
- Rework Required.
- Approved.
- Completed.
- Cancelled.

### To-Do List

Each user should have a personal To-Do List.

It should display:

- Tasks assigned to the user.
- Tasks due today.
- Tasks overdue.
- Upcoming deadlines.
- Pending reviews.
- Recently completed tasks.

Allow users to filter tasks by:

- Project.
- Department.
- Priority.
- Status.
- Deadline.
- Assigned user.

### Task Notifications

Provide in-app notifications when:

- A new task is assigned.
- A deadline is approaching.
- A task becomes overdue.
- A review is requested.
- A task is rejected.
- A task is approved.
- A task is reassigned.

---

# PART 9 — DESIGN DEPARTMENT

## 10. Design Module

The design module should support all graphic design and branding tasks.

### Design Task Information

- Project.
- Client.
- Design type.
- Design brief.
- Assigned designer.
- Requesting employee.
- Deadline.
- References.
- Required dimensions.
- Printing specifications.
- Production specifications.
- Files.
- Preview images.
- Notes.
- Revision history.
- Client feedback.
- Client approval status.

### Design Workflow

1. A design request is created.
2. The designer receives the task.
3. The designer begins work.
4. The designer uploads a preview or final artwork.
5. The design is sent to the client by the responsible employee.
6. The client may approve or request modifications.
7. The designer creates a revised version.
8. The final approved version is marked as client-approved.
9. The design becomes available for production.

### Important Rule

Design does not require mandatory internal approval.

The responsible employee may send the design directly to the client.

However, the system must record:

- Which design version was sent.
- When it was sent.
- Whether the client approved it.
- Whether modifications were requested.

### File Management

Support file uploads such as:

- JPG.
- PNG.
- PDF.
- SVG.
- AI.
- PSD.
- EPS.
- Other relevant design files.

Do not pretend to preview unsupported formats.

Store files securely and allow downloading.

---

# PART 10 — PRINTING DEPARTMENT

## 11. Printing Module

Create a dedicated printing management module.

### Printing Job Information

- Project.
- Client.
- Product name.
- Quantity.
- Dimensions.
- Material.
- Printing type.
- Color requirements.
- Finishing.
- Packaging.
- Supplier.
- Production location.
- Assigned employee.
- Deadline.
- Estimated cost.
- Actual cost.
- Status.
- Completion photos.
- Quality review.

### Printing Workflow

1. Printing task is created.
2. Required artwork is attached.
3. Material and specifications are recorded.
4. Production begins.
5. Completion photos are uploaded.
6. The work is submitted for quality review.
7. The reviewer approves or rejects.
8. Approved printing is ready for delivery.

The system must allow printing tasks to be handled internally or outsourced to suppliers.

---

# PART 11 — EXECUTION DEPARTMENT

## 12. Execution Module

Create a detailed module for physical advertising production and installation.

### Execution Job Information

- Project.
- Client.
- Work description.
- Product type.
- Dimensions.
- Quantity.
- Materials.
- Design reference.
- Fabrication specifications.
- Installation location.
- Installation date.
- Assigned employee.
- Assigned contractor.
- Required equipment.
- Estimated cost.
- Actual cost.
- Materials consumed.
- Deadline.
- Status.
- Photos.
- Quality approval.

### Execution Workflow

1. Execution task is created.
2. Specifications are recorded.
3. Materials are allocated.
4. Fabrication begins.
5. Installation or execution is completed.
6. The execution employee uploads completion photos.
7. The task is submitted for quality review.
8. A reviewer inspects the work.
9. The reviewer approves or rejects.
10. Approved work becomes eligible for delivery.

---

# PART 12 — MANDATORY QUALITY CONTROL

## 13. Photo-Based Quality Review

This feature is mandatory.

Every completed execution job must be documented with at least 5 photos before it can be submitted for review.

### Photo Requirements

- Minimum 5 photos per completed execution task.
- Photos must show the completed work clearly.
- Photos should cover different angles and relevant details.
- The system should display the images in a gallery.
- Images must be associated with the specific project and task.
- Photos must remain accessible after the task is completed.

The system must block review submission if fewer than 5 photos are uploaded.

The number of required photos should be configurable for other departments.

### Reviewer Assignment

Every job requiring quality review must have one assigned reviewer.

The reviewer is selected from the 5 registered users.

Reviewers may change from one job to another.

The reviewer must not be the employee who executed the task.

### Review Interface

The reviewer should see:

- Project name.
- Task description.
- Specifications.
- Required quantity.
- Required dimensions.
- Completion photos.
- Execution notes.
- Relevant design.
- Client requirements.

The reviewer can choose:

- Approve.
- Reject.

### Approval

If approved:

- Record the reviewer.
- Record the approval timestamp.
- Record the approved photo set/version.
- Change the task status to Approved.
- Make the task eligible for delivery.

### Rejection

If rejected:

- The reviewer must enter a rejection reason.
- The task becomes Rejected / Rework Required.
- The assigned employee is notified.
- The employee performs corrections.
- New completion photos are uploaded.
- The task is submitted for review again.

### Important Rules

- The executor cannot approve their own work.
- An approved task cannot be modified without invalidating its approval.
- If the work changes, the new version must be reviewed.
- Previous approvals must remain in the history but must not count as approval for the new version.
- The system must prevent delivery before approval.
- Every approval and rejection must be recorded.

The system must provide a complete quality control history.

---

# PART 13 — ACCOUNTING AND FINANCE

## 14. Accounting Module

Accounting must be integrated into the project from the first day.

The accountant should be able to open a project as soon as it is created and follow its financial status from the quotation stage until final collection.

Do not wait until the project is completed to begin financial tracking.

### Project Financial Information

Every project should contain:

- Quoted selling price.
- Approved selling price.
- Actual selling price.
- Expected material costs.
- Actual material costs.
- Printing costs.
- Execution costs.
- Design costs.
- Contractor costs.
- Supplier costs.
- Transportation costs.
- Installation costs.
- Other direct costs.
- Allocated operating expenses, if applicable.
- Discounts.
- Customer payments.
- Customer outstanding balance.
- Expected profit.
- Actual profit.

### Financial Workflow

1. A quotation is created.
2. Expected revenue is recorded.
3. Expected project costs are estimated.
4. The quotation is sent to the client.
5. The client accepts the quotation.
6. The project becomes confirmed.
7. Actual costs are recorded throughout execution.
8. Supplier invoices and payments are registered.
9. Client payments are recorded.
10. The project is delivered.
11. Final costs are reviewed.
12. Actual profitability is calculated.
13. Outstanding balances are tracked.
14. The project is financially settled when appropriate.

### Financial Calculations

The system should calculate:

Expected Gross Profit:

Expected Selling Price - Expected Direct Costs

Actual Gross Profit:

Actual Revenue - Actual Direct Costs

Net Company Profit:

Recognized Revenue - Actual Direct Costs - Operating Expenses - Other Applicable Expenses

All financial calculations must be consistent and clearly documented.

Do not mix cash receipts with revenue recognition.

Allow the company to distinguish between:

- Revenue earned.
- Revenue invoiced.
- Revenue collected.
- Expenses incurred.
- Expenses paid.
- Accounts receivable.
- Accounts payable.

### Payments

Each payment should include:

- Transaction ID.
- Related project.
- Client or supplier.
- Amount.
- Date.
- Payment method.
- Reference number.
- Notes.
- Supporting documents.
- Recorded by.

### Customer Payments

Support:

- Advance payments.
- Partial payments.
- Final payments.
- Multiple payments.
- Outstanding balances.
- Refunds.
- Payment history.

### Supplier Payments

Support:

- Supplier invoices.
- Partial payments.
- Full payments.
- Outstanding balances.
- Payment dates.
- Related projects.

### Financial Integrity

All financial calculations must be based on actual recorded transactions.

Never treat unpaid revenue as cash.

Never treat a partner withdrawal as an operating expense.

Never count the same cost twice.

Never count the same revenue twice.

Provide an audit trail for all financial changes.

---

# PART 14 — COMPANY EXPENSES

## 15. Expenses Module

Create a central company expenses page.

Expenses may include:

- Rent.
- Electricity.
- Internet.
- Salaries.
- Transportation.
- Fuel.
- Office expenses.
- Equipment.
- Maintenance.
- Marketing.
- Administrative costs.
- Other operating expenses.

### Expense Information

- Expense ID.
- Category.
- Description.
- Amount.
- Date.
- Payment method.
- Related project, if applicable.
- Supplier, if applicable.
- Invoice or receipt.
- Recorded by.
- Notes.

### Expense Classification

Separate:

- Direct project costs.
- General operating expenses.
- Capital expenditures.
- Partner withdrawals.
- Other financial movements.

Do not treat all expenses as equivalent.

Allow expenses to be allocated to projects where appropriate.

---

# PART 15 — PARTNER WITHDRAWALS

## 16. Partner Drawings Module

The company has 3 partners.

The application must include a dedicated page for tracking each partner's withdrawals from company funds.

### Partner Information

- Partner name.
- Partner ID.
- Active status.
- Profit-sharing percentage.
- Notes.

Initially, the company has 3 partners with equal profit-sharing percentages.

Default:

- Partner 1: 33.3333%.
- Partner 2: 33.3333%.
- Partner 3: 33.3333%.

The percentages should be configurable.

### Withdrawal Records

Every withdrawal must include:

- Withdrawal ID.
- Partner.
- Amount.
- Date.
- Payment method.
- Description.
- Recorded by.
- Supporting document.
- Notes.

### Withdrawal Dashboard

Display:

- Total withdrawals by Partner 1.
- Total withdrawals by Partner 2.
- Total withdrawals by Partner 3.
- Total company partner withdrawals.
- Monthly withdrawals.
- Last 3 months.
- Last 6 months.
- Current year.
- Custom date range.

### Important Accounting Rule

Partner withdrawals are not automatically company operating expenses.

They must be recorded separately from profit calculation.

The system must distinguish:

- Company profit.
- Profit allocated to each partner.
- Profit retained by the company.
- Partner withdrawals.
- Partner profit entitlement.
- Remaining balance owed to each partner.

---

# PART 16 — PROFIT DASHBOARD AND PROFIT DISTRIBUTION

## 17. Profit Reports

Create a dedicated profit dashboard.

The system must calculate company profit for:

- Current month.
- Previous month.
- Last 3 months.
- Last 6 months.
- Current year.
- Custom date range.

### Profit Calculation

The report should display:

- Total revenue.
- Total direct project costs.
- Total operating expenses.
- Other applicable expenses.
- Net profit.

The formula must be documented and configurable according to the company's accounting method.

### Partner Profit Distribution

The company has 3 partners.

Initially, profits should be calculated using equal profit-sharing percentages.

For example:

Net Distributable Profit = 300,000 EGP

Partner 1 = 100,000 EGP

Partner 2 = 100,000 EGP

Partner 3 = 100,000 EGP

This is an illustrative example only.

The application must use actual recorded financial data.

### Profit Distribution Interface

Display:

- Total net company profit.
- Selected reporting period.
- Profit-sharing percentage for each partner.
- Profit entitlement for each partner.
- Previous withdrawals.
- Remaining amount owed to each partner.
- Amount retained by the company.

### Important Rules

- Partner withdrawals must not reduce net profit as operating expenses.
- Profit distribution must not be confused with cash availability.
- Profit entitlement must not be confused with cash actually paid.
- Unpaid invoices must be handled according to the company's accounting method.
- Unrecorded project costs must not be silently ignored.
- Incomplete financial data should be flagged.
- The system should distinguish provisional profit from finalized profit.

Allow the company to close a financial period and generate a finalized profit report.

Provide a clear audit trail for any later adjustments.

---

# PART 17 — INVENTORY AND MATERIALS

## 18. Inventory Module

The company needs an inventory management system.

The inventory module should track materials used in execution and printing.

Examples:

- Iron.
- Aluminum.
- Acrylic.
- Stainless steel.
- Vinyl.
- Cladding materials.
- Printing paper.
- Ink.
- Adhesives.
- Fasteners.
- Other materials.

### Material Information

- Material ID.
- Material name.
- Category.
- Unit of measurement.
- Current quantity.
- Minimum stock level.
- Purchase price.
- Average cost.
- Supplier.
- Storage location.
- Notes.

### Units

Support:

- Pieces.
- Sheets.
- Meters.
- Square meters.
- Kilograms.
- Rolls.
- Liters.
- Other configurable units.

### Inventory Transactions

Record:

- Stock purchases.
- Stock additions.
- Material consumption.
- Returns.
- Adjustments.
- Damaged materials.
- Waste.
- Transfers, if applicable.

Each transaction should include:

- Transaction ID.
- Material.
- Quantity.
- Transaction type.
- Date.
- Related project.
- Supplier.
- Cost.
- Recorded by.
- Notes.

### Project Material Allocation

When a project requires materials:

- Allocate materials to the project.
- Record expected consumption.
- Record actual consumption.
- Deduct materials from available stock.
- Calculate actual material cost.
- Track remaining stock.

### Inventory Alerts

Display:

- Low stock.
- Materials below minimum quantity.
- Frequently used materials.
- Inventory valuation.
- Stock movement history.

### Important Rules

- Do not allow accidental negative inventory.
- If negative inventory is allowed as an exceptional case, require a clear warning and audit trail.
- Do not delete historical stock transactions.
- Correct errors through adjustments rather than destroying history.
- Prevent double deduction of materials.
- Support different material units.
- Ensure inventory costs flow correctly into project accounting.

---

# PART 18 — SUPPLIERS AND CONTRACTORS

## 19. Suppliers Module

The company needs to register and manage suppliers.

### Supplier Information

- Supplier ID.
- Company name.
- Contact person.
- Phone.
- Email.
- Address.
- Supplied materials.
- Supplied services.
- Notes.
- Previous transactions.
- Purchase history.
- Invoices.
- Payments.
- Outstanding balance.

### Supplier History

Display:

- All purchases.
- Related projects.
- Material prices.
- Payment history.
- Outstanding balances.
- Uploaded invoices.
- Notes.

Allow price comparisons between suppliers.

## 20. Contractors Module

The company also needs a contractors database.

### Contractor Information

- Contractor ID.
- Name.
- Company name, if applicable.
- Phone.
- Email.
- Service category.
- Skills.
- Pricing.
- Previous projects.
- Performance notes.
- Payment history.
- Outstanding balance.

### Contractor Assignment

Allow assigning contractors to specific project tasks.

Record:

- Contractor.
- Project.
- Task.
- Scope of work.
- Agreed price.
- Actual cost.
- Deadline.
- Status.
- Completion photos.
- Quality review.
- Payments.

---

# PART 19 — DELIVERY AND PROJECT COMPLETION

## 21. Delivery Management

A project must not be considered completed merely because its production task is finished.

The application must distinguish:

- Production completed.
- Quality approved.
- Ready for delivery.
- Delivered to client.
- Financially settled.
- Fully completed.

### Delivery Information

- Project.
- Delivery date.
- Delivered by.
- Delivery method.
- Client recipient.
- Delivery notes.
- Supporting photos or documents.
- Delivery confirmation.

### Completion Rules

A project may be marked as delivered only after all mandatory quality approvals are complete.

Financial settlement may occur before or after delivery, depending on company policy.

A project should be marked fully completed only when its operational and financial requirements are satisfied, or when an authorized user explicitly closes it with a documented exception.

---

# PART 20 — EXCEL EXPORT

## 22. Excel Reporting System

Excel export is a mandatory feature.

The system must support exporting data to professional .xlsx workbooks.

### Exportable Data

- Projects.
- Tasks.
- Clients.
- Quotations.
- Execution.
- Printing.
- Design.
- Quality control.
- Accounting.
- Payments.
- Expenses.
- Partner withdrawals.
- Profit reports.
- Inventory.
- Suppliers.
- Contractors.

### Excel Export Filters

Allow users to select:

- Date range.
- Client.
- Project.
- Department.
- Status.
- Employee.
- Supplier.
- Contractor.
- Partner.
- Financial period.

### Export Mode 1 — Lightweight Excel

Contains:

- Project details.
- Client.
- Status.
- Financial information.
- Reviewer.
- Approval status.
- Image links.
- File references.

### Export Mode 2 — Full Excel Report With Embedded Images

The system must be able to generate Excel workbooks containing actual embedded photos.

Example report:

Project: ABC Developments

Task: Installation of 10 Advertising Flags

Status: Approved

Reviewer: Mohamed

Approval Date: 28 December 2026

Photos:

- Photo 1.
- Photo 2.
- Photo 3.
- Photo 4.
- Photo 5.

The images must be physically embedded inside the workbook, not merely linked.

### Excel Design

- Arabic-first.
- Proper RTL sheet layout where practical.
- Professional headers.
- Clear tables.
- Filters.
- Freeze panes.
- Formatted numbers.
- Date formatting.
- Appropriate column widths.
- Organized image galleries.
- Printable report layout where possible.

### Important

Large image exports may produce very large files.

Provide options to:

- Export compressed images.
- Export original images.
- Export selected projects.
- Export a single project.
- Export lightweight reports.

Do not freeze the application while generating large reports.

Use a reliable Excel generation library.

---

# PART 21 — FILES AND PHOTOS

## 23. File Storage

The application must store:

- Project images.
- Execution completion photos.
- Design previews.
- Design source files.
- Printing artwork.
- Client files.
- Quotations.
- Invoices.
- Receipts.
- Delivery documents.
- Other attachments.

### Storage Requirements

- Files must be associated with the correct database record.
- Files must be accessible from the related project.
- Files must not disappear when the browser is closed.
- Uploads must be validated.
- Image size should be controlled.
- File types should be restricted to appropriate formats.
- Storage usage must be monitored.

### Photo Management

Support:

- Uploading multiple photos.
- Photo previews.
- Full-size viewing.
- Downloading.
- Photo galleries.
- Upload timestamps.
- User identification.
- Association with specific tasks.
- Review history.

### Security

Private company photos and documents must not be publicly accessible by default.

Use private storage and authenticated access.

Do not expose permanent public URLs to confidential files.

---

# PART 22 — ACTIVITY LOG AND AUDIT TRAIL

## 24. Activity History

The application must record important actions.

Examples:

- Project created.
- Project modified.
- Task assigned.
- Task status changed.
- Quotation sent.
- Client approval recorded.
- Photos uploaded.
- Review requested.
- Job approved.
- Job rejected.
- Inventory adjusted.
- Payment recorded.
- Expense recorded.
- Partner withdrawal recorded.
- Financial report finalized.

### Activity Information

- User.
- Action.
- Related record.
- Date and time.
- Previous value, when relevant.
- New value, when relevant.
- Notes.

Financial records and approvals should have especially strong audit trails.

Do not silently delete important financial or approval history.

Use corrections, reversals, or controlled adjustments instead.

---

# PART 23 — NOTIFICATIONS

## 25. Notification System

The application should have an in-app notification center.

Notifications should include:

- New task assignment.
- Deadline approaching.
- Overdue task.
- Quotation ready.
- Client approval received.
- Review requested.
- Job rejected.
- Job approved.
- Delivery required.
- Low inventory.
- Outstanding customer balance.
- Supplier payment due.

Notifications should be relevant and not overwhelming.

Allow users to mark notifications as read.

Optional browser notifications may be added if technically feasible without paid services.

---

# PART 24 — ARABIC UI AND DESIGN

## 26. User Interface

The application must be Arabic-first.

### Requirements

- Full Arabic interface.
- RTL layout.
- Arabic navigation.
- Arabic forms.
- Arabic reports.
- Arabic error messages.
- Arabic validation.
- Arabic dates and numbers where appropriate.

Allow English terminology in technical descriptions if useful.

### Responsive Design

The application must work well on:

- Desktop computers.
- Laptops.
- Tablets.
- Android phones.
- iPhones.

### PWA

Implement Progressive Web App functionality where practical.

The application should be installable on mobile devices and behave like an app.

### Design Style

Create a professional internal management system.

The design should be:

- Modern.
- Clean.
- Professional.
- Easy to navigate.
- Consistent.
- Fast.
- Suitable for business operations.

Use Colorvision branding where appropriate.

Avoid unnecessary animations.

Avoid overly complicated interfaces.

Avoid excessive modal windows.

Make data entry fast and practical.

---

# PART 25 — TECHNICAL ARCHITECTURE

## 27. Technology Selection

I want a reliable architecture with zero mandatory costs.

Evaluate suitable technologies for:

- Frontend.
- Backend.
- Database.
- Authentication.
- File storage.
- Hosting.
- Excel generation.
- PDF generation.
- Backup.

Potential technologies include:

- React.
- Next.js.
- TypeScript.
- Tailwind CSS.
- Supabase.
- PostgreSQL.
- Cloudflare Pages.
- Firebase.
- Other genuinely free alternatives.

Do not choose technologies simply because they are popular.

Choose based on:

- Reliability.
- Long-term maintainability.
- Free-tier limits.
- Storage limits.
- Database limits.
- Security.
- Ease of backup.
- Ease of migration.
- Compatibility with Arabic RTL.
- Suitability for 5 simultaneous users.
- Suitability for 2 years of company operations.

### Architecture Requirements

- Real persistent database.
- Proper authentication.
- Secure access control.
- Reliable data relationships.
- Server-side validation.
- Transactional financial operations.
- Reliable file storage.
- Error handling.
- Audit logging.
- Database migrations.
- Clean source code.
- Maintainable components.

Do not use browser local storage as the primary database.

Do not use static JSON files as the primary source of company data.

Do not rely on an Excel workbook as the live database.

---

# PART 26 — ZERO-COST REQUIREMENT

## 28. Strict Budget

The project must have a zero-cost target.

I do not want to pay for:

- Hosting.
- Database subscriptions.
- Domain names.
- User licenses.
- Storage subscriptions.
- Development tools.
- Mandatory API services.
- PDF services.
- Excel services.
- Paid authentication services.

Use genuinely free services and open-source software where possible.

A free hosting subdomain is acceptable.

### Important

Do not promise that any provider's free tier will remain free forever.

Verify the current free-tier limits before selecting a provider.

Explain the trade-offs clearly.

The system must be designed so that:

- The source code is accessible.
- The database can be exported.
- The files can be downloaded or backed up.
- The application can be migrated.
- The company is not permanently locked into a provider.

If zero-cost hosting is not enough to guarantee uninterrupted service, explain the limitation and design the best possible free solution.

Do not hide important limitations.

---

# PART 27 — BACKUP AND DATA RECOVERY

## 29. Backup System

The company must not lose its operational data.

The system must support regular backups of:

- Database records.
- Uploaded images.
- Design files.
- Financial records.
- Quotations.
- Inventory records.
- Approval history.
- Activity logs.

### Backup Requirements

- Automated backups where possible.
- Manual backup option.
- Downloadable backup files.
- Exportable database.
- Backup restoration instructions.
- Recovery testing.

### Important

A database backup alone is not sufficient if uploaded files are stored separately.

The backup system must include both database records and associated files.

If the chosen free hosting provider cannot offer automated backups, provide a reliable alternative that remains free.

---

# PART 28 — SECURITY

## 30. Security Requirements

The system contains confidential company information and financial data.

Implement:

- Secure authentication.
- Password hashing.
- HTTPS.
- Session management.
- Input validation.
- SQL injection prevention.
- XSS prevention.
- Secure file uploads.
- Private storage.
- Access control.
- Protection against accidental deletion.
- Audit trails.
- Rate limiting where practical.
- Secure environment variables.

Do not expose API secrets or database credentials in frontend code.

Do not store passwords in plaintext.

Do not hardcode administrator credentials.

Do not allow unauthorized access to private project files.

---

# PART 29 — PERFORMANCE AND RELIABILITY

## 31. Application Performance

The application should be designed for a small team of 5 users but should not be limited to a fragile prototype.

Requirements:

- Fast loading.
- Responsive navigation.
- Efficient database queries.
- Pagination for large tables.
- Search and filtering.
- Efficient image loading.
- Image compression.
- Controlled file uploads.
- Reliable Excel generation.
- Graceful error handling.

The application should be able to handle increasing numbers of projects, tasks, clients, and financial transactions.

Do not assume that 5 users means the application can ignore database architecture or security.

---

# PART 30 — DATA MODEL

## 32. Database Structure

Design a normalized and maintainable database.

Suggested entities include:

- Users.
- Clients.
- Projects.
- Quotations.
- Quotation Items.
- Tasks.
- Task Assignments.
- Design Files.
- Project Files.
- Photos.
- Quality Reviews.
- Review History.
- Deliveries.
- Suppliers.
- Supplier Invoices.
- Supplier Payments.
- Contractors.
- Contractor Assignments.
- Inventory Items.
- Inventory Transactions.
- Material Allocations.
- Financial Transactions.
- Project Costs.
- Customer Invoices.
- Customer Payments.
- Company Expenses.
- Partners.
- Partner Withdrawals.
- Profit Distribution Records.
- Notifications.
- Activity Logs.
- Settings.

### Database Rules

- Every record must have a unique identifier.
- Use foreign keys where appropriate.
- Prevent invalid relationships.
- Preserve financial history.
- Preserve approval history.
- Avoid duplicated data.
- Use transactions for critical financial operations.
- Support future changes through migrations.

The final database schema must be based on the actual workflow and not simply copied from this suggested list.

---

# PART 31 — TESTING

## 33. Mandatory Testing

Before deployment, test the complete application.

### Authentication

- Login.
- Logout.
- Password reset.
- User management.
- Session security.

### Projects

- Create project.
- Edit project.
- Assign client.
- Create tasks.
- Change status.
- Upload files.
- Search projects.
- Export projects.

### Quotations

- Create quotation.
- Assign designer.
- Upload quotation.
- Send quotation.
- Accept quotation.
- Reject quotation.
- Revise quotation.
- Convert quotation to project.

### Tasks

- Assign task.
- Update task.
- Change deadline.
- Upload files.
- Complete task.
- Track history.

### Quality Control

- Reject review submission with fewer than 5 photos for execution.
- Allow submission with 5 or more photos.
- Prevent executor from approving own work.
- Approve task.
- Reject task.
- Require rejection reason.
- Rework task.
- Resubmit with new photos.
- Ensure previous approvals do not count for a modified version.
- Prevent delivery before required approval.

### Accounting

- Record project revenue.
- Record project costs.
- Record payments.
- Calculate outstanding balances.
- Calculate project profitability.
- Record company expenses.
- Record supplier payments.
- Prevent duplicate transactions.

### Partner Withdrawals

- Record withdrawal.
- Calculate withdrawals by partner.
- Calculate total withdrawals.
- Ensure withdrawals do not reduce net profit as operating expenses.

### Profit Reports

- Monthly profit.
- Three-month profit.
- Six-month profit.
- Partner profit entitlement.
- Partner withdrawal balances.
- Profit distribution.
- Financial period finalization.

### Inventory

- Purchase materials.
- Add stock.
- Allocate materials to projects.
- Deduct materials.
- Return materials.
- Adjust inventory.
- Prevent accidental negative stock.
- Calculate material costs.

### Excel

- Export projects.
- Export tasks.
- Export financial reports.
- Export images as links.
- Export actual embedded images.
- Validate Arabic formatting.
- Validate large exports.

### Reliability

- Test backup.
- Test restoration.
- Test migration.
- Test application on mobile.
- Test application on desktop.
- Test simultaneous use by multiple users.

---

# PART 32 — DEVELOPMENT PROCESS

## 34. Development Phases

Do not build the entire system in one uncontrolled coding session.

Follow these phases.

### Phase 1 — Requirements Analysis

Analyze the entire specification.

Identify:

- Missing information.
- Conflicting requirements.
- Business rules requiring clarification.
- Financial assumptions.
- Workflow assumptions.
- Storage requirements.
- Technical risks.

Ask questions in Arabic.

Avoid asking the same question multiple times.

Group related questions where appropriate.

Do not invent company processes.

### Phase 2 — Architecture

Produce:

- System architecture.
- Technology comparison.
- Hosting recommendation.
- Database schema.
- User interface structure.
- Workflow diagrams.
- Financial calculation definitions.
- Backup strategy.
- Security strategy.

Verify current free-tier limits if web research is available.

### Phase 3 — UI/UX Design

Create:

- Dashboard.
- Projects.
- Tasks.
- Clients.
- Quotations.
- Design.
- Printing.
- Execution.
- Quality Control.
- Accounting.
- Partner Withdrawals.
- Profit Reports.
- Inventory.
- Suppliers.
- Contractors.

Make the interface Arabic RTL and responsive.

### Phase 4 — Database and Backend

Implement:

- Database.
- Authentication.
- User accounts.
- Project relationships.
- Task relationships.
- Financial records.
- File storage.
- Approval rules.
- Activity logs.

### Phase 5 — Core Application

Build the main operating modules.

Prioritize:

1. Authentication.
2. Clients.
3. Projects.
4. Tasks.
5. Quotations.
6. Design.
7. Printing.
8. Execution.
9. Quality Control.

### Phase 6 — Financial System

Build:

- Accounting.
- Project costs.
- Customer payments.
- Supplier payments.
- Company expenses.
- Partner withdrawals.
- Profit calculation.
- Profit distribution.

Financial calculations must be tested independently.

### Phase 7 — Inventory and External Parties

Build:

- Inventory.
- Material allocation.
- Suppliers.
- Contractors.
- Purchase records.
- Stock movement.

### Phase 8 — Reports and Export

Build:

- Dashboard analytics.
- Excel exports.
- Excel exports with embedded photos.
- PDF quotation generation.
- Financial reports.
- Inventory reports.

### Phase 9 — Testing

Test every major business workflow.

Fix errors before deployment.

### Phase 10 — Deployment

Deploy to a genuinely free hosting solution.

Provide complete deployment instructions.

### Phase 11 — Documentation

Provide:

- User guide in Arabic.
- Installation guide.
- Database guide.
- Backup guide.
- Restore guide.
- Deployment guide.
- Maintenance guide.
- Source code documentation.

---

# PART 33 — DELIVERABLES

## 35. Final Deliverables

The completed project must include:

1. Working web application.
2. Arabic RTL interface.
3. Responsive desktop and mobile UI.
4. PWA functionality where feasible.
5. Secure authentication.
6. Database.
7. Project management.
8. Client management.
9. Quotations.
10. Task management.
11. Design module.
12. Printing module.
13. Execution module.
14. Photo-based quality control.
15. Accounting.
16. Company expenses.
17. Partner withdrawals.
18. Profit reports.
19. Profit distribution.
20. Inventory.
21. Suppliers.
22. Contractors.
23. Excel export.
24. Excel export with embedded photos.
25. Backup and restore.
26. Activity history.
27. Notifications.
28. Source code.
29. Deployment instructions.
30. Documentation.

---

# FINAL INSTRUCTIONS

Build this system as a real business management application.

Do not create a simple demo and claim it is production-ready.

Do not use fake financial data.

Do not use fake approval workflows.

Do not make approval rules only visual; enforce them in the backend.

Do not use local browser storage as the primary database.

Do not promise free hosting forever.

Do not sacrifice data security.

Do not silently ignore incomplete financial records.

Do not invent company workflows without confirmation.

Keep the source code maintainable.

Make all financial calculations transparent.

Make all important actions auditable.

Keep the application Arabic-first.

Keep the system easy to use for a small team.

The goal is a practical, reliable, zero-cost-target internal operating system for Colorvision Advertising that can be used for years.

**Start by analyzing the requirements, identifying missing information, and preparing the architecture. Then implement the application in organized phases.**

Communicate with me in Arabic throughout the planning and development process.

If you need clarification, ask me directly before implementing a business rule that could affect operations, accounting, approvals, or company data.
