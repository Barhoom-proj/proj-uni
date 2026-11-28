import React from "react";
import { Link, useLocation } from "react-router-dom";
import {
  CalendarCheck2, Clock3, Search, UsersRound,
  UserRoundCheck, UserRoundX, RefreshCw, Pencil, Save, X, UserPlus
} from "lucide-react";
import { Avatar, Card, Dialog, SectionTitle, StatCard, StatusPill } from "../components/UI.jsx";
import { getManagerDailyAttendance } from "../services/dailyAttendanceApi.js";
import {
  getEmployees,
  updateEmployee,
  setEmployeeAccess,
  createEmployee
} from "../services/employeeManagementApi.js";

function todayBahrain() {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Bahrain", year: "numeric", month: "2-digit", day: "2-digit"
    }).formatToParts(new Date()).map(({ type, value }) => [type, value])
  );
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export default function MyTeam() {
  const location = useLocation();
  const [search, setSearch] = React.useState(
    new URLSearchParams(location.search).get("q") || ""
  );
  const [department, setDepartment] = React.useState("All");
  const [accountFilter, setAccountFilter] = React.useState("All");
  const [employees, setEmployees] = React.useState([]);
  const [daily, setDaily] = React.useState([]);
  const [loading, setLoading] = React.useState(true);
  const [busyId, setBusyId] = React.useState(null);
  const [error, setError] = React.useState("");
  const [message, setMessage] = React.useState("");
  const [refresh, setRefresh] = React.useState(0);
  const [editing, setEditing] = React.useState(null);
  const [fullName, setFullName] = React.useState("");
  const [newDepartment, setNewDepartment] = React.useState("");
  const [showAdd, setShowAdd] = React.useState(false);
  const [addName, setAddName] = React.useState("");
  const [addEmail, setAddEmail] = React.useState("");
  const [addDepartment, setAddDepartment] = React.useState("");
  const [adding, setAdding] = React.useState(false);

  React.useEffect(() => {
    setSearch(new URLSearchParams(location.search).get("q") || "");
  }, [location.search]);

  React.useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError("");
      try {
        const [staff, status] = await Promise.all([
          getEmployees(),
          getManagerDailyAttendance(todayBahrain())
        ]);
        if (!active) return;
        setEmployees(staff);
        setDaily(status.employees);
      } catch (err) {
        if (active) setError(err.message || "Unable to load employees.");
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => { active = false; };
  }, [refresh]);

  const statusById = new Map(daily.map(item => [Number(item.employeeId), item.status]));
  const departments = [...new Set(employees.map(e => e.department).filter(Boolean))].sort();
  const filtered = employees.filter(e => {
    const term = search.trim().toLowerCase();
    return (
      (!term || [e.employeeName, e.email, String(e.employeeId), e.department]
        .some(value => String(value || "").toLowerCase().includes(term))) &&
      (department === "All" || e.department === department) &&
      (accountFilter === "All" || e.accountStatus === accountFilter)
    );
  });

  const activeCount = employees.filter(e => e.accountStatus === "Active").length;
  const disabledCount = employees.filter(e => e.accountStatus === "Disabled").length;
  const presentCount = daily.filter(e => e.status === "Present").length;
  const lateCount = daily.filter(e => e.status === "Late").length;

  function beginEdit(employee) {
    setEditing(employee.employeeId);
    setFullName(employee.employeeName);
    setNewDepartment(employee.department || "");
    setError("");
    setMessage("");
  }

  async function saveEdit(id) {
    setBusyId(id);
    setError("");
    setMessage("");
    try {
      await updateEmployee(id, { fullName, department: newDepartment });
      setEmployees(await getEmployees());
      setEditing(null);
      setMessage("Employee details saved.");
    } catch (err) {
      setError(err.message || "Unable to save employee details.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleAddEmployee(event) {
    event.preventDefault();
    if (adding) return;
    setAdding(true);
    setError("");
    setMessage("");
    try {
      const response = await createEmployee({
        fullName: addName.trim(),
        email: addEmail.trim(),
        department: addDepartment.trim()
      });
      setShowAdd(false);
      setAddName("");
      setAddEmail("");
      setAddDepartment("");
      setMessage(response.message || "Employee created successfully.");
      setRefresh(value => value + 1);
    } catch (err) {
      setError(err.message || "Unable to add employee.");
    } finally {
      setAdding(false);
    }
  }

  async function changeAccess(employee) {
    const enable = employee.accountStatus === "Disabled";
    if (!window.confirm(
      `${enable ? "Enable" : "Disable"} sign-in for ${employee.employeeName}?`
    )) return;
    setBusyId(employee.employeeId);
    setError("");
    setMessage("");
    try {
      await setEmployeeAccess(employee.cognitoSub, enable);
      setEmployees(await getEmployees());
      setMessage(`Account ${enable ? "enabled" : "disabled"} successfully.`);
    } catch (err) {
      setError(err.message || "Unable to change account access.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">TEAM MANAGEMENT</span>
          <h1>My Team</h1>
          <p>Manage real employee details and Cognito account access.</p>
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <button type="button" className="btn btn-primary" onClick={() => {
            setError("");
            setMessage("");
            setShowAdd(true);
          }}>
            <UserPlus size={17} /> Add Employee
          </button>
          <Link to="/manager/schedules" className="btn btn-outline">
            <CalendarCheck2 size={17} /> Work Schedules
          </Link>
        </div>
      </div>

      {showAdd && (
        <Dialog title="Add Employee" onClose={() => { if (!adding) setShowAdd(false); }}>
          <form onSubmit={handleAddEmployee} style={{ display: "grid", gap: 14 }}>
            <div className="field">
              <label htmlFor="add-employee-name">Full name</label>
              <input id="add-employee-name" value={addName}
                onChange={e => setAddName(e.target.value)}
                minLength={2} maxLength={150} required disabled={adding}
                placeholder="Employee full name" />
            </div>
            <div className="field">
              <label htmlFor="add-employee-email">Work email</label>
              <input id="add-employee-email" type="email" value={addEmail}
                onChange={e => setAddEmail(e.target.value)}
                maxLength={255} required disabled={adding}
                placeholder="employee@example.com" />
            </div>
            <div className="field">
              <label htmlFor="add-employee-department">Department</label>
              <input id="add-employee-department" value={addDepartment}
                onChange={e => setAddDepartment(e.target.value)}
                maxLength={100} disabled={adding}
                placeholder="IT Department" />
            </div>
            <p className="footnote">
              Creating an employee sends a Cognito invitation email containing
              sign-in instructions. Use a test email address you control first.
            </p>
            {error && <p role="alert" style={{ color: "#c62828" }}>{error}</p>}
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <button type="submit" className="btn btn-primary" disabled={adding}>
                <UserPlus size={16} /> {adding ? "Creating..." : "Create Employee"}
              </button>
              <button type="button" className="btn btn-outline"
                disabled={adding} onClick={() => setShowAdd(false)}>
                Cancel
              </button>
            </div>
          </form>
        </Dialog>
      )}

      <div className="stat-grid four">
        <StatCard label="Total Employees" value={employees.length} icon={UsersRound} tone="blue" />
        <StatCard label="Active Accounts" value={activeCount} icon={UserRoundCheck} tone="green" />
        <StatCard label="Disabled Accounts" value={disabledCount} icon={UserRoundX} tone="red" />
        <StatCard label="Late Today" value={lateCount} icon={Clock3} tone="amber" />
      </div>

      <Card className="filter-card">
        <div className="filters">
          <div className="field grow">
            <label htmlFor="team-search">Search team</label>
            <div className="search-input">
              <Search size={17} />
              <input id="team-search" type="search" value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Name, email, employee ID or department" />
            </div>
          </div>
          <div className="field">
            <label htmlFor="team-dept">Department</label>
            <select id="team-dept" value={department} onChange={e => setDepartment(e.target.value)}>
              <option value="All">All departments</option>
              {departments.map(d => <option key={d} value={d}>{d}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="team-account">Account</label>
            <select id="team-account" value={accountFilter} onChange={e => setAccountFilter(e.target.value)}>
              <option value="All">All statuses</option>
              <option value="Active">Active</option>
              <option value="Disabled">Disabled</option>
              <option value="Not Linked">Not Linked</option>
            </select>
          </div>
          <button type="button" className="btn btn-outline" disabled={loading || busyId !== null}
            onClick={() => setRefresh(v => v + 1)}>
            <RefreshCw size={16} /> Refresh
          </button>
        </div>
      </Card>

      <Card>
        <SectionTitle icon={UsersRound}>Registered Employees</SectionTitle>
        {error && <p role="alert" style={{ color: "#c62828" }}>{error}</p>}
        {message && <p role="status" style={{ color: "#167d46" }}>{message}</p>}
        {loading ? <p>Loading employees from AWS...</p> : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Employee</th><th>Email</th><th>Department</th>
                  <th>Account</th><th>Today</th><th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(employee => {
                  const busy = busyId === employee.employeeId;
                  const isEditing = editing === employee.employeeId;
                  return (
                    <tr key={employee.employeeId}>
                      <td>
                        {isEditing ? (
                          <input aria-label="Employee name" value={fullName}
                            onChange={e => setFullName(e.target.value)} maxLength={150} />
                        ) : (
                          <div className="person-cell">
                            <Avatar name={employee.employeeName} size="sm" />
                            <strong>{employee.employeeName}</strong>
                          </div>
                        )}
                      </td>
                      <td>{employee.email}</td>
                      <td>
                        {isEditing ? (
                          <input aria-label="Department" value={newDepartment}
                            onChange={e => setNewDepartment(e.target.value)} maxLength={100} />
                        ) : (employee.department || "—")}
                      </td>
                      <td>{employee.accountStatus}</td>
                      <td><StatusPill status={statusById.get(employee.employeeId) || "No Schedule"} /></td>
                      <td>
                        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                          {isEditing ? (
                            <>
                              <button type="button" className="btn btn-primary btn-tiny"
                                disabled={busy} onClick={() => saveEdit(employee.employeeId)}>
                                <Save size={14} /> Save
                              </button>
                              <button type="button" className="btn btn-outline btn-tiny"
                                disabled={busy} onClick={() => setEditing(null)}>
                                <X size={14} /> Cancel
                              </button>
                            </>
                          ) : (
                            <>
                              <button type="button" className="btn btn-outline btn-tiny"
                                disabled={busyId !== null} onClick={() => beginEdit(employee)}>
                                <Pencil size={14} /> Edit
                              </button>
                              {employee.accountStatus !== "Not Linked" && (
                                <button type="button" className="btn btn-outline btn-tiny"
                                  disabled={busyId !== null}
                                  onClick={() => changeAccess(employee)}>
                                  {employee.accountStatus === "Active" ? "Disable" : "Enable"}
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {filtered.length === 0 && (
                  <tr><td colSpan={6}>No employees match your filters.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
        <p className="footnote">
          {filtered.length} of {employees.length} registered employees.
          Active/Disabled status comes from Cognito. Today's status comes from saved schedules and attendance.
          {` ${presentCount} employee(s) checked in on time today.`}
        </p>
        <p className="footnote">
          Name and department changes update MySQL. Email is read-only to avoid a mismatch with Cognito.
          Disabling accounts does not delete past attendance records.
        </p>
      </Card>
    </>
  );
}
