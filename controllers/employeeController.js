const mongoose = require('mongoose');
const Employee = require('../models/employee');
const Department = require('../models/department');
const UserAccount = require('../models/userAccount');
const { encrypt, decrypt } = require('../services/encryption');
const { nextEmployeeIdFrom, temporaryPassword: createTemporaryPassword } = require('../services/employeeIdentity');

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function employeeFormData(body) {
  return {
    employeeId: String(body.employeeId || '').trim(),
    name: String(body.name || '').trim(),
    jobTitle: String(body.jobTitle || '').trim(),
    department: String(body.department || ''),
    status: String(body.status || 'Active'),
    email: String(body.email || '').trim(),
    phone: String(body.phone || '').trim(),
    startDate: String(body.startDate || ''),
  };
}

function contactErrors(formData) {
  const errors = {};
  if (formData.email.length > 120 || !/^\S+@\S+\.\S+$/.test(formData.email)) {
    errors.email = { message: 'Enter a valid email address (maximum 120 characters).' };
  }
  if (!formData.phone || formData.phone.length > 30) {
    errors.phone = { message: 'Enter a phone number of 30 characters or fewer.' };
  }
  return errors;
}

function toEmployeeView(employee) {
  const record = employee.toObject();
  const contact = JSON.parse(decrypt(record.contactEncrypted));
  delete record.contactEncrypted;
  return { ...record, email: contact.email, phone: contact.phone };
}

async function nextAvailableEmployeeId() {
  const employeeIds = await Employee.distinct('employeeId');
  let employeeId = nextEmployeeIdFrom(employeeIds);
  while (await UserAccount.exists({ username: employeeId.toLowerCase() })) {
    employeeIds.push(employeeId);
    employeeId = nextEmployeeIdFrom(employeeIds);
  }
  return employeeId;
}

async function renderForm(res, view, formData, errors, statusCode) {
  const [departments, employeeId] = await Promise.all([
    Department.find().sort({ name: 1 }),
    view === 'employees/create' ? nextAvailableEmployeeId() : Promise.resolve(null),
  ]);
  if (view === 'employees/create') {
    formData.employeeId = employeeId;
  }
  return res.status(statusCode || 200).render(view, {
    title: view === 'employees/edit' ? 'Edit team member' : 'Add team member',
    employee: formData,
    departments,
    errors: errors || {},
  });
}

module.exports.index = async function index(req, res, next) {
  try {
    const search = String(req.query.search || '').trim();
    const status = String(req.query.status || '');
    const department = String(req.query.department || '');
    const filter = {};
    if (search) {
      const regex = new RegExp(escapeRegex(search), 'i');
      filter.$or = req.currentUser.role === 'admin'
        ? [{ employeeId: regex }, { name: regex }, { jobTitle: regex }]
        : [{ name: regex }, { jobTitle: regex }];
    }
    if (['Active', 'On leave', 'Inactive'].includes(status)) filter.status = status;
    if (department && mongoose.isValidObjectId(department)) filter.department = department;

    const [employees, departments] = await Promise.all([
      Employee.find(filter).populate('department', 'name').sort({ name: 1 }),
      Department.find().sort({ name: 1 }),
    ]);
    res.render('employees/index', {
      title: 'The team',
      employees,
      departments,
      filters: { search, status, department },
    });
  } catch (error) {
    next(error);
  }
};

module.exports.createForm = async function createForm(req, res, next) {
  try {
    await renderForm(res, 'employees/create', {}, {}, 200);
  } catch (error) {
    next(error);
  }
};

module.exports.create = async function create(req, res, next) {
  const formData = employeeFormData(req.body);
  const invalidContact = contactErrors(formData);
  if (Object.keys(invalidContact).length) {
    return renderForm(res, 'employees/create', formData, invalidContact, 400).catch(next);
  }
  try {
    formData.employeeId = await nextAvailableEmployeeId();
    const employee = new Employee({
      employeeId: formData.employeeId,
      name: formData.name,
      jobTitle: formData.jobTitle,
      department: formData.department,
      status: formData.status,
      startDate: formData.startDate,
      contactEncrypted: encrypt(JSON.stringify({ email: formData.email, phone: formData.phone })),
    });
    await employee.save();

    const temporaryPassword = createTemporaryPassword(employee.name, employee.employeeId);
    const staffAccount = new UserAccount({
      username: employee.employeeId.toLowerCase(),
      password: await UserAccount.hashPassword(temporaryPassword),
      role: 'staff',
      employee: employee._id,
      mustChangePassword: true,
    });

    try {
      await staffAccount.save();
    } catch (accountError) {
      await Employee.findByIdAndDelete(employee._id);
      if (accountError.name === 'ValidationError' || accountError.code === 11000) {
        const errors = accountError.errors || {};
        errors.employeeId = { message: 'This generated ID is already in use. Please submit again to retry.' };
        return renderForm(res, 'employees/create', formData, errors, 400).catch(next);
      }
      return next(accountError);
    }

    req.session.staffCredentials = {
      username: staffAccount.username,
      passwordEncrypted: encrypt(temporaryPassword),
      employeeName: employee.name,
    };
    res.redirect(`/employees/${employee._id}?notice=Team%20member%20and%20Staff%20account%20created.`);
  } catch (error) {
    if (error.name === 'ValidationError' || error.code === 11000) {
      const errors = error.errors || {};
      if (error.code === 11000) {
        errors.employeeId = { message: 'The generated ID was just claimed. Please submit again to retry.' };
      }
      return renderForm(res, 'employees/create', formData, errors, 400).catch(next);
    }
    next(error);
  }
};

module.exports.show = async function show(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return next();
    const employee = await Employee.findById(req.params.id)
      .select('+contactEncrypted')
      .populate('department', 'name description');
    if (!employee) return next();
    res.render('employees/show', { title: employee.name, employee: toEmployeeView(employee) });
  } catch (error) {
    next(error);
  }
};

module.exports.editForm = async function editForm(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return next();
    const employee = await Employee.findById(req.params.id).select('+contactEncrypted');
    if (!employee) return next();
    const formData = toEmployeeView(employee);
    formData.startDate = formData.startDate.toISOString().slice(0, 10);
    await renderForm(res, 'employees/edit', formData, {}, 200);
  } catch (error) {
    next(error);
  }
};

module.exports.update = async function update(req, res, next) {
  const formData = employeeFormData(req.body);
  formData._id = req.params.id;
  const invalidContact = contactErrors(formData);
  if (Object.keys(invalidContact).length) {
    return renderForm(res, 'employees/edit', formData, invalidContact, 400).catch(next);
  }
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return next();
    const employee = await Employee.findById(req.params.id).select('+contactEncrypted');
    if (!employee) return next();
    Object.assign(employee, {
      name: formData.name,
      jobTitle: formData.jobTitle,
      department: formData.department,
      status: formData.status,
      startDate: formData.startDate,
      contactEncrypted: encrypt(JSON.stringify({ email: formData.email, phone: formData.phone })),
    });
    await employee.save();
    res.redirect(`/employees/${employee._id}?notice=Team%20member%20updated%20successfully.`);
  } catch (error) {
    if (error.name === 'ValidationError' || error.code === 11000) {
      const errors = error.errors || {};
      if (error.code === 11000) {
        errors.employeeId = { message: 'That employee ID is already in use.' };
      }
      return renderForm(res, 'employees/edit', formData, errors, 400).catch(next);
    }
    next(error);
  }
};

module.exports.remove = async function remove(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return next();
    const employee = await Employee.findByIdAndDelete(req.params.id);
    if (!employee) return next();
    await UserAccount.deleteOne({ employee: employee._id });
    res.redirect('/employees?notice=Team%20member%20record%20removed.');
  } catch (error) {
    next(error);
  }
};
