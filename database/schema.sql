CREATE DATABASE IF NOT EXISTS hrms_db;
USE hrms_db;

-- Departments Table
CREATE TABLE IF NOT EXISTS departments (
    dept_id INT PRIMARY KEY AUTO_INCREMENT,
    department_name VARCHAR(100) NOT NULL UNIQUE,
    manager_id INT
);

-- Employees Table
CREATE TABLE IF NOT EXISTS employees (
    emp_id INT PRIMARY KEY AUTO_INCREMENT,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(100) UNIQUE NOT NULL,
    dob DATE NOT NULL,
    department_id INT,
    position VARCHAR(50),
    base_salary DECIMAL(10, 2) NOT NULL,
    password VARCHAR(255) NOT NULL,
    role ENUM('Admin', 'HR', 'Employee') DEFAULT 'Employee',
    FOREIGN KEY (department_id) REFERENCES departments(dept_id)
);

-- Leaves Table
CREATE TABLE IF NOT EXISTS leaves (
    leave_id INT PRIMARY KEY AUTO_INCREMENT,
    emp_id INT,
    leave_type ENUM('Sick', 'Casual', 'Earned') NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    status ENUM('Pending', 'Approved', 'Rejected') DEFAULT 'Pending',
    FOREIGN KEY (emp_id) REFERENCES employees(emp_id)
);

-- 4. Salary/Payroll Table
CREATE TABLE IF NOT EXISTS salary (
    salary_id INT PRIMARY KEY AUTO_INCREMENT,
    emp_id INT,
    month VARCHAR(20),
    basic_salary DECIMAL(10, 2),
    deductions DECIMAL(10, 2),
    net_pay DECIMAL(10, 2),
    pay_date DATE,
    FOREIGN KEY (emp_id) REFERENCES employees(emp_id)
);

-- SEED DATA: Create a default Admin user
-- Password is 'admin123' (hashed using bcrypt for demo purposes)
INSERT INTO employees (name, email, dob, position, base_salary, password, role)
VALUES ('System Admin', 'admin@hrms.com', '1990-01-01', 'Administrator', 50000.00, '$2a$10$X.x.x.x.x.x.x.x.x.x.x.x.x', 'Admin');
-- Note: You will need to register a real user via API to get a valid working hash if this dummy hash fails, 
-- or use the registration endpoint provided in the code below.