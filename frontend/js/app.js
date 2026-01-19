const API_URL = 'http://localhost:3000/api';

// ================= GLOBAL: AUTH & NAVIGATION =================

const user = JSON.parse(localStorage.getItem('user'));

// 1. Redirect Logic (Fixes Infinite Loop)
if (!user && window.location.pathname.includes('dashboard.html')) {
    window.location.href = 'index.html';
} else if (user && window.location.pathname.includes('index.html')) {
    window.location.href = 'dashboard.html';
}

// 2. Initialize Dashboard
if (user && document.getElementById('welcomeMsg')) {
    document.getElementById('welcomeMsg').innerText = `Welcome, ${user.name}`;
    document.getElementById('userRoleDisplay').innerText = `Role: ${user.role}`;
    
    // Show/Hide Sections based on Role
    if (user.role === 'Admin' || user.role === 'HR') {
        document.getElementById('adminSection').classList.remove('d-none');
        document.getElementById('adminMenu').classList.remove('d-none'); // Show Sidebar Links
        loadAdminView();
    } else {
        document.getElementById('employeeSection').classList.remove('d-none');
        loadEmployeeView();
    }
}

// 3. Admin Sidebar Navigation (Switch Tabs)
function showAdminPage(pageId) {
    // Hide all views
    document.getElementById('adminDashboardView').classList.add('d-none');
    document.getElementById('adminPayrollView').classList.add('d-none');

    // Show selected view
    if (pageId === 'dashboard') {
        document.getElementById('adminDashboardView').classList.remove('d-none');
    } else if (pageId === 'payroll') {
        document.getElementById('adminPayrollView').classList.remove('d-none');
        loadPayrollSystem(); // Load data only when clicked
    }
}

function logout() {
    localStorage.removeItem('user');
    window.location.href = 'index.html';
}

// ================= ADMIN DASHBOARD FUNCTIONS =================

async function loadAdminView() {
    try {
        // A. Load Stats
        const statsRes = await fetch(`${API_URL}/stats`);
        const stats = await statsRes.json();
        document.getElementById('totalEmp').innerText = stats.employees;
        document.getElementById('pendingLeaves').innerText = stats.pendingLeaves;

        // B. Load Employees Table
        const empRes = await fetch(`${API_URL}/employees`);
        const employees = await empRes.json();
        const empTable = document.getElementById('employeeTableBody');
        empTable.innerHTML = employees.map(e => `
            <tr>
            <td>${e.name}</td>
            <td>${e.email}</td>
            <td>${e.role}</td>
            <td>Rs. ${e.salary}</td>
            <td>
                <button onclick="openEditModal(${e.emp_id}, '${e.name}', '${e.email}', '${e.role}', '${e.position}', ${e.salary})" class="btn btn-sm btn-warning">✏</button>
                <button onclick="deleteEmployee(${e.emp_id})" class="btn btn-sm btn-danger">🗑</button>
            </td>
            </tr>
        `).join('');

        // C. Load Leave Requests
        loadAdminLeaves();

    } catch (err) { console.error("Error loading admin data:", err); }
}

async function loadAdminLeaves() {
    const res = await fetch(`${API_URL}/leaves`);
    const leaves = await res.json();
    const table = document.getElementById('adminLeaveTable');
    
    table.innerHTML = leaves.map(l => `
        <tr>
            <td>${l.name}</td>
            <td>${l.leave_type}</td>
            <td>${l.start_date.split('T')[0]} to ${l.end_date.split('T')[0]}</td>
            <td>${l.days}</td>
            <td><span class="badge ${getStatusBadge(l.status)}">${l.status}</span></td>
            <td>
                ${l.status === 'Pending' ? `
                <button onclick="updateLeave(${l.leave_id}, 'Approved')" class="btn btn-sm btn-success">✔</button>
                <button onclick="updateLeave(${l.leave_id}, 'Rejected')" class="btn btn-sm btn-danger">✖</button>
                ` : '-'}
            </td>
        </tr>
    `).join('');
}

async function updateLeave(id, status) {
    if(!confirm(`Mark this leave as ${status}?`)) return;
    
    await fetch(`${API_URL}/leaves/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status })
    });
    loadAdminView(); // Refresh data
}


async function deleteEmployee(id){
    if(!confirm('Are you sure you want to delete this employee? This can not be undone.')) return;

    const res = await fetch(`${API_URL}/employees/${id}`,{method: 'DELETE'})

    if(res.ok){
        alert("Emplyee deleted!");
        loadAdminView();
    }else{
        alert("Error occured during deleteting!")
    }
}


function openEditModal(id, name, email, role, position, salary){
    document.getElementById('editEmpId').value = id;
    document.getElementById('editEmpName').value = name;
    document.getElementById('editEmpEmail').value = email;
    document.getElementById('editEmpRole').value = role;
    document.getElementById('editEmpPosition').value = position;
    document.getElementById('editEmpSalary').value = salary;

    new bootstrap.Modal(document.getElementById('editEmployeeModal')).show();
}

const editEmpForm = document.getElementById("editEmployeeForm");
if(editEmpForm){
    editEmpForm.addEventListener('submit', async (e)=>{
        e.preventDefault();

        const id = document.getElementById("editEmpId").value;
        const payload = {
            name: document.getElementById('editEmpName').value,
            email: document.getElementById('editEmpEmail').value,
            role: document.getElementById('editEmpRole').value,
            position: document.getElementById('editEmpPosition').value,
            salary: document.getElementById('editEmpSalary').value,
        };

        const res = await fetch(`${API_URL}/employees/${id}`,{
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(payload)
        });

        if(res.ok){
            alert("Employee updated");
            const modalEl = document.getElementById("editEmployeeModal");
            const modal = bootstrap.Modal.getInstance(modalEl);
            modal.hide();

            loadAdminView();
        }else{
            alert("Error updating Employee")
        }
    });
}

// CSV Export
function downloadReport() {
    window.location.href = `${API_URL}/reports/leaves`;
}

// ================= ADMIN PAYROLL FUNCTIONS =================

async function loadPayrollSystem() {
    try {
        // A. Load Employee Dropdown
        const empRes = await fetch(`${API_URL}/employees`);
        const employees = await empRes.json();
        const select = document.getElementById('payrollEmpSelect');
        
        // Ensure we handle cases where emp_id might be missing or named 'id'
        select.innerHTML = '<option value="">Select Employee...</option>' + 
            employees.map(e => `<option value="${e.emp_id || e.id}">${e.name} (Base: Rs. ${e.salary})</option>`).join('');

        // B. Load History
        const histRes = await fetch(`${API_URL}/payroll`);
        const history = await histRes.json();
        const table = document.getElementById('payrollTableBody');
        
        table.innerHTML = history.map(p => `
            <tr>
                <td>${p.name}</td>
                <td>${p.month}</td>
                <td>Rs. ${p.basic_salary}</td>
                <td class="fw-bold text-success">Rs. ${p.net_pay}</td>
                <td>${p.pay_date.split('T')[0]}</td>
            </tr>
        `).join('');

    } catch (err) { console.error("Error loading payroll:", err); }
}

// Handle Payroll Form Submit
const payrollForm = document.getElementById('payrollForm');
if(payrollForm) {
    payrollForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const payload = {
            emp_id: document.getElementById('payrollEmpSelect').value,
            month: document.getElementById('payrollMonth').value,
            bonuses: document.getElementById('payrollBonus').value,
            deductions_manual: document.getElementById('payrollDeduct').value
        };

        const res = await fetch(`${API_URL}/payroll/process`, {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify(payload)
        });

        if(res.ok) {
            alert("Payroll Processed Successfully!");
            loadPayrollSystem(); // Refresh table
            payrollForm.reset();
        } else {
            alert("Error processing payroll.");
        }
    });
}

// ================= EMPLOYEE FUNCTIONS =================

async function loadEmployeeView() {
    // 1. Show Salary
    if (user.salary) {
        document.getElementById('mySalary').innerText = `Rs. ${user.salary}`;
    }
    
    // 2. Load My Leaves
    const res = await fetch(`${API_URL}/leaves/${user.emp_id}`);
    const leaves = await res.json();
    const table = document.getElementById('myLeaveTable');
    
    table.innerHTML = leaves.map(l => `
        <tr>
            <td>${l.leave_type}</td>
            <td>${l.start_date.split('T')[0]}</td>
            <td>${l.end_date.split('T')[0]}</td>
            <td><span class="badge ${getStatusBadge(l.status)}">${l.status}</span></td>
        </tr>
    `).join('');

    // 3. Load Payroll History (NEW LINE)
    loadMyPayroll();
}

// Handle Apply Leave Form
const applyLeaveForm = document.getElementById('applyLeaveForm');
if(applyLeaveForm) {
    applyLeaveForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const data = {
            emp_id: user.emp_id,
            leave_type: document.getElementById('leaveType').value,
            start_date: document.getElementById('leaveStart').value,
            end_date: document.getElementById('leaveEnd').value
        };

        const res = await fetch(`${API_URL}/leaves/apply`, {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify(data)
        });

        if(res.ok) {
            alert('Leave Applied!');
            const modal = bootstrap.Modal.getInstance(document.getElementById('applyLeaveModal'));
            modal.hide();
            loadEmployeeView();
        }
    });
}

// ================= SHARED: ADD EMPLOYEE =================

const addEmpForm = document.getElementById('addEmployeeForm');
if(addEmpForm) {
    addEmpForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const payload = {
            name: document.getElementById('empName').value,
            email: document.getElementById('empEmail').value,
            dob: document.getElementById('empDob').value,
            password: document.getElementById('empPassword').value,
            role: document.getElementById('empRole').value,
            position: document.getElementById('empPosition').value,
            salary: document.getElementById('empSalary').value,
            dept_id: 1 // Default department if not selected
        };

        const res = await fetch(`${API_URL}/employees`, {
            method: 'POST', 
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify(payload)
        });

        if(res.ok) {
            alert("Employee Added!");
            const modal = bootstrap.Modal.getInstance(document.getElementById('addEmployeeModal'));
            modal.hide();
            loadAdminView(); // Refresh list
        } else {
            alert("Error adding employee");
        }
    });
}

// ================= LOGIN PAGE LOGIC =================
const loginForm = document.getElementById('loginForm');
if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = document.getElementById('email').value;
        const password = document.getElementById('password').value;
        
        const res = await fetch(`${API_URL}/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password })
        });
        const data = await res.json();
        
        if (res.ok) {
            localStorage.setItem('user', JSON.stringify(data));
            window.location.href = 'dashboard.html';
        } else {
            alert(data.message);
        }
    });
}

// ================= NEW: PAYROLL & PDF GENERATION =================

// 1. Load Employee's Salary History Table
async function loadMyPayroll() {
    // Fetch data for the logged-in user
    const res = await fetch(`${API_URL}/payroll/history/${user.emp_id}`);
    const history = await res.json();
    const table = document.getElementById('myPayrollTable');

    // Handle empty state
    if(history.length === 0) {
        table.innerHTML = '<tr><td colspan="4" class="text-center text-muted">No payslips generated by HR yet.</td></tr>';
        return;
    }

    // Generate Rows
    table.innerHTML = history.map(p => `
        <tr>
            <td class="fw-bold">${p.month}</td>
            <td><span class="badge bg-success">Processed</span></td>
            <td>Rs. ${p.net_pay}</td>
            <td>
                <button onclick="generatePayslip(${p.salary_id})" class="btn btn-sm btn-outline-primary">
                    📄 Download Slip
                </button>
            </td>
        </tr>
    `).join('');
}

// 2. Generate Payslip PDF (Strictly based on HR Data)
async function generatePayslip(salaryId) {
    const { jsPDF } = window.jspdf; // Load library
    
    // A. Fetch the EXACT record processed by HR
    const res = await fetch(`${API_URL}/payroll/slip/${salaryId}`);
    if(!res.ok) return alert("Error fetching payslip data");
    const data = await res.json();

    // B. Calculate Breakdown
    const basic = parseFloat(data.basic_salary);
    const deductions = parseFloat(data.deductions); 
    const net = parseFloat(data.net_pay);
    
    // Reverse calculate Bonus
    let bonus = (net + deductions) - basic;
    if (bonus < 0) bonus = 0;

    // C. Create PDF
    const doc = new jsPDF();

    // Header
    doc.setFontSize(22);
    doc.setTextColor(40, 40, 40);
    doc.text("TECH SOLUTIONS INC.", 105, 20, null, null, "center");
    
    doc.setFontSize(14);
    doc.setTextColor(100);
    doc.text("Salary Slip", 105, 28, null, null, "center");

    doc.setFontSize(12);
    doc.setTextColor(0);
    doc.text(`For Month: ${data.month}`, 105, 36, null, null, "center");

    // Employee Details Box
    doc.setDrawColor(200);
    doc.setFillColor(245, 245, 245);
    doc.rect(14, 45, 182, 25, "F"); 
    doc.rect(14, 45, 182, 25, "S");

    doc.setFontSize(10);
    doc.text(`Name: ${data.name}`, 20, 53);
    doc.text(`Email: ${data.email}`, 20, 60);
    doc.text(`Position: ${data.position}`, 120, 53);
    doc.text(`Paid On: ${data.pay_date.split('T')[0]}`, 120, 60);

    // Financial Table
    doc.autoTable({
        startY: 80,
        head: [['Earnings', 'Amount', 'Deductions', 'Amount']],
        body: [
            ['Basic Salary', `Rs. ${basic.toFixed(2)}`, 'Tax & Leaves', `Rs. ${deductions.toFixed(2)}`],
            ['Bonus / Incentives', `Rs. ${bonus.toFixed(2)}`, '', ''],
            [{content: 'Total Earnings', styles: {fontStyle: 'bold'}}, `Rs. ${(basic + bonus).toFixed(2)}`, 
             {content: 'Total Deductions', styles: {fontStyle: 'bold'}}, `Rs. ${deductions.toFixed(2)}`],
            [{content: 'NET PAYABLE', colSpan: 2, styles: {fillColor: [46, 204, 113], textColor: 255, halign: 'center'}}, 
             {content: `Rs. ${net.toFixed(2)}`, colSpan: 2, styles: {fillColor: [46, 204, 113], textColor: 255, halign: 'center'}}]
        ],
        theme: 'grid',
        headStyles: { fillColor: [52, 73, 94] }
    });

    // Footer
    doc.text("** System Generated Slip **", 105, doc.lastAutoTable.finalY + 20, null, null, "center");

    // Save
    doc.save(`Payslip_${data.name}_${data.month}.pdf`);
}

// Helper for Colors
function getStatusBadge(status) {
    if (status === 'Approved') return 'bg-success';
    if (status === 'Rejected') return 'bg-danger';
    return 'bg-warning text-dark';
}