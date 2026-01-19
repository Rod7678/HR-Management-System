const express = require('express');
const mysql = require('mysql2');
const bcrypt = require('bcryptjs');
const cors = require('cors');
const { Parser } = require('json2csv');
require('dotenv').config();

const app = express();
app.use(cors());
app.use(express.json());

// --- DATABASE CONNECTION ---
const db = mysql.createConnection({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASS, 
    database: process.env.DB_NAME
});

db.connect(err => {
    if (err) {
        console.error('Database connection failed: ' + err.stack);
        return;
    }
    console.log("Connected to MySQL Database.");
});

// 1. Login Endpoint (Secure Version)
app.post('/api/login', (req, res) => {
    const { email, password } = req.body;
    const query = "SELECT * FROM employees WHERE email = ?";

    db.query(query, [email], async (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        if (results.length === 0) return res.status(401).json({ message: "User not found" });

        const user = results[0];

        // Compare plain text password with the Hash in DB
        const isMatch = await bcrypt.compare(password, user.password);

        if (!isMatch) return res.status(401).json({ message: "Invalid credentials" });

        res.json({ 
            message: "Login successful", 
            role: user.role, 
            name: user.name,
            salary: user.base_salary,
            emp_id: user.emp_id
        });
    });
});

// 2. Add New Employee
app.post('/api/employees', async (req, res) => {
    const { name, email, dob, dept_id, position, salary, password, role } = req.body;
    
    try {
        const hashedPassword = await bcrypt.hash(password, 10);
        const query = "INSERT INTO employees (name, email, dob, department_id, position, base_salary, password, role) VALUES (?, ?, ?, ?, ?, ?, ?, ?)";
        
        db.query(query, [name, email, dob, dept_id, position, salary, hashedPassword, role], (err, result) => {
            if (err) return res.status(500).send(err);
            res.status(201).json({ message: "Employee added successfully" });
        });
    } catch (err) {
        res.status(500).send("Error encrypting password");
    }
});

// 3. Get Dashboard Stats
app.get('/api/stats', (req, res) => {
    const q1 = "SELECT COUNT(*) as empCount FROM employees";
    const q2 = "SELECT COUNT(*) as leaveCount FROM leaves WHERE status='Pending'";
    
    db.query(q1, (err, r1) => {
        if(err) return res.status(500).send(err);
        db.query(q2, (err, r2) => {
            if(err) return res.status(500).send(err);
            res.json({
                employees: r1[0].empCount,
                pendingLeaves: r2[0].leaveCount
            });
        });
    });
});

// 4. Get All Employees (For Lists & Dropdowns)
app.get('/api/employees', (req, res) => {
    // IMPORTANT: We include 'emp_id' so the Payroll dropdown works!
    const query = "SELECT emp_id, name, email, role, position, base_salary as salary FROM employees";
    db.query(query, (err, results) => {
        if (err) return res.status(500).send(err);
        res.json(results);
    });
});

// --- LEAVE MANAGEMENT ---

// 5. Apply for Leave
app.post('/api/leaves/apply', (req, res) => {
    const { emp_id, leave_type, start_date, end_date } = req.body;
    const query = "INSERT INTO leaves (emp_id, leave_type, start_date, end_date) VALUES (?, ?, ?, ?)";
    
    db.query(query, [emp_id, leave_type, start_date, end_date], (err, result) => {
        if (err) return res.status(500).send(err);
        res.json({ message: "Leave request submitted" });
    });
});

// 6. Get All Leaves (Admin View - Uses LEFT JOIN to show requests even if user deleted)
app.get('/api/leaves', (req, res) => {
    const query = `
        SELECT l.leave_id, l.leave_type, l.start_date, l.end_date, (DATEDIFF(l.end_date, l.start_date) + 1) AS days, l.status, e.name 
        FROM leaves l 
        LEFT JOIN employees e ON l.emp_id = e.emp_id 
        ORDER BY l.status = 'Pending' DESC, l.start_date DESC`;
        
    db.query(query, (err, results) => {
        if (err) return res.status(500).send(err);
        res.json(results);
    });
});

// 7. Get Single Employee Leaves (Employee View)
app.get('/api/leaves/:emp_id', (req, res) => {
    const query = "SELECT * FROM leaves WHERE emp_id = ? ORDER BY start_date DESC";
    db.query(query, [req.params.emp_id], (err, results) => {
        if (err) return res.status(500).send(err);
        res.json(results);
    });
});

// 8. Approve/Reject Leave
app.put('/api/leaves/:id', (req, res) => {
    const { status } = req.body;
    const query = "UPDATE leaves SET status = ? WHERE leave_id = ?";
    
    db.query(query, [status, req.params.id], (err, result) => {
        if (err) return res.status(500).send(err);
        res.json({ message: "Leave status updated" });
    });
});

// --- REPORTING ---

// 9. Export CSV Report (With Day Calculation)
app.get('/api/reports/leaves', (req, res) => {
    const query = `
        SELECT 
            e.name, 
            l.leave_type, 
            l.start_date, 
            l.end_date, 
            (DATEDIFF(l.end_date, l.start_date) + 1) AS days, 
            l.status 
        FROM leaves l 
        JOIN employees e ON l.emp_id = e.emp_id`;
    
    db.query(query, (err, results) => {
        if(err) return res.status(500).send(err);
        
        try {
            const parser = new Parser({ 
                fields: ['name', 'leave_type', 'start_date', 'end_date', 'days', 'status'] 
            });
            const csv = parser.parse(results);
            res.header('Content-Type', 'text/csv');
            res.attachment('leaves.csv');
            res.send(csv);
        } catch (e) { res.status(500).send("CSV Error"); }
    });
});

// --- PAYROLL SYSTEM ---

// 10. Process Payroll
app.post('/api/payroll/process', (req, res) => {
    const { emp_id, month, bonuses, deductions_manual } = req.body;
    
    // Get Base Salary first
    db.query("SELECT base_salary FROM employees WHERE emp_id = ?", [emp_id], (err, results) => {
        if (err || results.length === 0) return res.status(404).send("Employee not found");

        const baseSalary = parseFloat(results[0].base_salary);
        const dailySalary = baseSalary / 30;
        const leaveQuery = `
              SELECT SUM(DATEDIFF(end_date, start_date) + 1) as leaveDays
              FROM leaves
              WHERE emp_id = ?
              AND status = 'Approved'
              AND DATE_FORMAT(start_date, '%Y-%m') = ?`;
        db.query(leaveQuery, [emp_id, month], (err, leaveResult) =>{
            if(err) return res.status(500).send(err);

            const leaveDays = leaveResult[0].leaveDays || 0;

            const leaveDeduction = leaveDays * dailySalary;
            const tax = baseSalary * 0.10; 
            const manualDeduction = parseFloat(deductions_manual) || 0;
            const totalDeductions = tax + leaveDeduction + manualDeduction;
            const netPay = (baseSalary + (parseFloat(bonuses) || 0)) - totalDeductions;

            const insertQuery = "INSERT INTO salary (emp_id, month, basic_salary, deductions, net_pay, pay_date) VALUES (?, ?, ?, ?, ?, CURDATE())";
            db.query(insertQuery, [emp_id, month, baseSalary, totalDeductions, netPay], (err, resInsert) => {
                if(err) return res.status(500).send(err);
                res.json({ 
                        message: "Payroll Processed", 
                        baseSalary: baseSalary,
                        leaveDays: leaveDays,
                        leaveDeduction: leaveDeduction.toFixed(2),
                        netPay: netPay.toFixed(2)
                    });
            });
        })

        
    });
});

// 11. Get Payroll History
app.get('/api/payroll', (req, res) => {
    const query = `
        SELECT s.salary_id, e.name, s.month, s.basic_salary, s.net_pay, s.pay_date 
        FROM salary s 
        JOIN employees e ON s.emp_id = e.emp_id 
        ORDER BY s.pay_date DESC`;
        
    db.query(query, (err, results) => {
        if(err) return res.status(500).send(err);
        res.json(results);
    });
});

// 12.Edit Employee detail
app.put('/api/employees/:id',(req, res)=>{
    const {name, email, position, role, salary} = req.body;
    const query = "UPDATE employees SET name=?, email=?, role=?, position=?, base_salary=? WHERE emp_id = ?";

    db.query(query, [name, email, role, position, salary, req.params.id], (err, result)=>{
        if(err) return res.status(500).send(err);
        res.json({message: "Employees data update successfully"});
    });
});

// 13.Delete employee 
app.delete('/api/employees/:id', (req, res)=>{
    const query = 'DELETE FROM employees WHERE emp_id = ?'

    db.query(query, [req.params.id], (err, result)=>{
        if(err) return res.status(500).send(err);
        res.json({message: "Employee deleted successfully"});
    });
});


// 14.Get single Salary record(for payslip PDF)
app.get('/api/payroll/slip/:id', (req, res)=>{
    const query = `
        SELECT s.*, e.name, e.email, e.position, e.role
        FROM salary s 
        JOIN employees e ON s.emp_id = e.emp_id
        WHERE s.salary_id = ?
    `;

    db.query(query, [req.params.id], (err, results)=>{
        if(err) return res.status(500).send(err);
        if(results.length === 0) return res.status(404).send("Record Not Found");
        res.json(results[0]);
    });
});

// 15.Get Payroll History(For Employee view Only)
app.get('/api/payroll/history/:emp_id', (req, res)=>{
    const query = "SELECT * FROM salary WHERE emp_id = ? ORDER BY pay_date DESC";
    db.query(query, [req.params.emp_id], (err, results)=>{
        if(err) return res.status(500).send(err);
        res.json(results);
    });
});


const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));