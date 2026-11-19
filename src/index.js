// Payment application state
let invoices = [];
let appliedAmounts = {};
let selectedCustomer = null;
let allCustomers = [];
let allBillingGroups = [];
let selectedBillingGroupIds = [];
let billingGroupsLoaded = false;

/**
 * Show or hide the Payment Information and Invoices sections based on invoice data
 */
function updateSectionVisibility() {
  const paymentInfoSection = document.querySelector('.payment-info-section');
  const invoicesSection = document.querySelector('.invoices-section');
  
  if (invoices.length === 0 || !selectedCustomer) {
    // Always show sections, but disable them if no customer selected
    paymentInfoSection.style.display = 'block';
    invoicesSection.style.display = 'block';
    paymentInfoSection.classList.add('section-disabled');
    invoicesSection.classList.add('section-disabled');
  } else {
    paymentInfoSection.style.display = 'block';
    invoicesSection.style.display = 'block';
    paymentInfoSection.classList.remove('section-disabled');
    invoicesSection.classList.remove('section-disabled');
  }
}

/**
 * Open customer lookup - calls FileMaker to fetch customer list
 */
window.openCustomerLookup = function () {
  console.log("Opening customer lookup");

  const scriptParam = JSON.stringify({
    mode: "customerLookup",
  });

  if (window.FileMaker) {
    try {
      window.FileMaker.PerformScript("INV_G003 - Receive Payment", scriptParam);
    } catch (error) {
      console.error("Error calling FileMaker:", error);
      alert("Error fetching customer list. Check console.");
    }
  } else {
    alert("FileMaker not available");
  }
};

/**
 * Function that FileMaker calls to display customer modal
 * Parameter: Array of customer objects or JSON string
 */
window.displayCustomerModal = function (customerData) {
  console.log("Displaying customer modal with data:", customerData);

  if (typeof customerData === "string") {
    try {
      customerData = JSON.parse(customerData);
    } catch (e) {
      console.error("Failed to parse customerData as JSON:", e);
      alert("Error parsing customer data. Check console.");
      return;
    }
  }

  if (typeof customerData === "object" && !Array.isArray(customerData)) {
    if (Array.isArray(customerData.data)) {
      customerData = customerData.data;
    } else if (Array.isArray(customerData.customers)) {
      customerData = customerData.customers;
    } else if (Array.isArray(customerData.records)) {
      customerData = customerData.records;
    }
  }

  if (!Array.isArray(customerData)) {
    console.error("customerData is not an array:", customerData);
    alert("Customer data must be an array");
    return;
  }

  allCustomers = customerData;
  renderCustomerList(customerData);

  const modal = document.getElementById("customerModal");
  modal.style.display = "flex";
};

/**
 * Render customer list in modal
 */
function renderCustomerList(customers) {
  const tbody = document.getElementById("customerListBody");
  tbody.innerHTML = "";

  customers.forEach((customer) => {
    const row = document.createElement("tr");
    row.innerHTML = `
      <td onclick="selectCustomer('${customer.__kp_Customer}', '${customer.Customer_Name.replace(/'/g, "\\'")}')">
        <strong>${customer.Customer_Name}</strong><br>
        <small style="color: #7f8c8d;">ID: ${customer.__kp_Customer}</small>
      </td>
    `;
    tbody.appendChild(row);
  });
}

/**
 * Filter customer list
 */
window.filterCustomerList = function () {
  const filterInput = document.getElementById("customerFilter");
  const filter = filterInput.value.toLowerCase();
  
  console.log("Filtering with:", filter);
  console.log("allCustomers:", allCustomers);
  
  if (!allCustomers || allCustomers.length === 0) {
    console.warn("No customers to filter");
    return;
  }
  
  const filtered = allCustomers.filter((customer) => {
    const name = (customer.Customer_Name || "").toLowerCase();
    const id = (customer.__kp_Customer || "").toLowerCase();
    return name.includes(filter) || id.includes(filter);
  });
  
  console.log("Filtered results:", filtered);
  renderCustomerList(filtered);
};

/**
 * Select a customer and close modal
 */
window.selectCustomer = function (customerId, customerName) {
  console.log("Selected customer:", customerId, customerName);

  selectedCustomer = {
    id: customerId,
    name: customerName,
  };

  // Update button text
  const btn = document.getElementById("selectCustomerBtn");
  btn.textContent = `${customerName} (${customerId})`;

  window.closeCustomerModal();

  // Call FileMaker to fetch invoices for this customer
  const scriptParam = JSON.stringify({
    mode: "invoiceArray",
    customerId: customerId,
  });

  if (window.FileMaker) {
    try {
      window.FileMaker.PerformScript("INV_G003 - Receive Payment", scriptParam);
    } catch (error) {
      console.error("Error calling FileMaker:", error);
      alert("Error fetching invoices. Check console.");
    }
  }
};

/**
 * Display processing modal
 */
window.showProcessingModal = function (message = "Processing payment...") {
  document.getElementById("processingMessage").textContent = message;
  const modal = document.getElementById("processingModal");
  modal.style.display = "flex";
};

/**
 * Hide processing modal
 */
window.hideProcessingModal = function () {
  const modal = document.getElementById("processingModal");
  modal.style.display = "none";
};

/**
 * Callback function that FileMaker calls when payment processing is complete
 * Parameter format:
 * {
 *   successInvoices: ["INV001", "INV002"],
 *   failedInvoices: ["INV003"],
 *   message: "Payment processed"
 * }
 */
window.paymentProcessingComplete = function (result) {
  hideProcessingModal();
  
  console.log("paymentProcessingComplete called with:", result);
  
  if (!result) {
    showErrorModal("No response from FileMaker.");
    return;
  }

  // Parse if it's a JSON string
  if (typeof result === 'string') {
    try {
      result = JSON.parse(result);
      console.log("Parsed result:", result);
    } catch (e) {
      console.error("Failed to parse result as JSON:", e);
      showErrorModal("Error parsing response from FileMaker.");
      return;
    }
  }

  const successInvoices = result.successInvoices || [];
  const failedInvoices = result.failedInvoices || [];
  const message = result.message || "Payment processing complete.";

  console.log("Success invoices:", successInvoices);
  console.log("Failed invoices:", failedInvoices);
  console.log("Message:", message);

  // Show results modal
  showResultsModal(successInvoices, failedInvoices, message);

  // If all invoices were processed successfully, reset the form after closing
  if (successInvoices.length > 0 && failedInvoices.length === 0) {
    // User will close the modal, then we reset
  }
};

/**
 * Display results modal with success and failed invoices
 */
window.showResultsModal = function (successInvoices, failedInvoices, message) {
  console.log("showResultsModal called with:", { successInvoices, failedInvoices, message });
  
  const resultsMessageEl = document.getElementById("resultsMessage");
  const successDiv = document.getElementById("successInvoices");
  const failedDiv = document.getElementById("failedInvoices");
  const successList = document.getElementById("successList");
  const failedList = document.getElementById("failedList");

  console.log("Elements found:", {
    resultsMessageEl: !!resultsMessageEl,
    successDiv: !!successDiv,
    failedDiv: !!failedDiv,
    successList: !!successList,
    failedList: !!failedList
  });

  if (!resultsMessageEl || !successDiv || !failedDiv || !successList || !failedList) {
    console.error("One or more modal elements not found!");
    showErrorModal("Error displaying results. Please check console.");
    return;
  }

  resultsMessageEl.textContent = message;

  // Clear previous lists
  successList.innerHTML = "";
  failedList.innerHTML = "";

  // Show/hide success section
  if (successInvoices && successInvoices.length > 0) {
    console.log("Showing success invoices:", successInvoices);
    successDiv.style.display = "block";
    successInvoices.forEach((invoiceNum) => {
      const li = document.createElement("li");
      li.textContent = invoiceNum;
      li.style.color = "#27ae60";
      successList.appendChild(li);
    });
  } else {
    successDiv.style.display = "none";
  }

  // Show/hide failed section
  if (failedInvoices && failedInvoices.length > 0) {
    console.log("Showing failed invoices:", failedInvoices);
    failedDiv.style.display = "block";
    failedInvoices.forEach((invoiceNum) => {
      const li = document.createElement("li");
      li.textContent = invoiceNum;
      li.style.color = "#e74c3c";
      failedList.appendChild(li);
    });
  } else {
    failedDiv.style.display = "none";
  }

  const modal = document.getElementById("resultsModal");
  if (!modal) {
    console.error("Results modal element not found!");
    showErrorModal("Error displaying results modal. Please check console.");
    return;
  }

  console.log("Displaying results modal");
  modal.style.display = "flex";
};

/**
 * Close results modal
 */
window.closeResultsModal = function () {
  const modal = document.getElementById("resultsModal");
  modal.style.display = "none";
  
  // Reset form after closing results
  resetForm();
  
  // Open customer lookup again for next payment
  if (window.FileMaker) {
    openCustomerLookup();
  }
};

/**
 * Display error modal
 */
window.showErrorModal = function (message) {
  document.getElementById("errorMessage").textContent = message;
  const modal = document.getElementById("errorModal");
  modal.style.display = "flex";
};

/**
 * Close error modal
 */
window.closeErrorModal = function () {
  const modal = document.getElementById("errorModal");
  modal.style.display = "none";
};

/**
 * Close customer modal
 */
window.closeCustomerModal = function () {
  const modal = document.getElementById("customerModal");
  modal.style.display = "none";
  document.getElementById("customerFilter").value = "";
};

/**
 * Switch between modal tabs
 */
window.switchTab = function (tabName) {
  // Hide all tabs
  const tabs = document.querySelectorAll(".modal-tab");
  tabs.forEach((tab) => {
    tab.classList.remove("modal-tab-active");
  });

  // Remove active class from all tab buttons
  const buttons = document.querySelectorAll(".tab-button");
  buttons.forEach((button) => {
    button.classList.remove("tab-active");
  });

  // Show selected tab
  const selectedTab = document.getElementById(tabName + "Tab");
  if (selectedTab) {
    selectedTab.classList.add("modal-tab-active");
  }

  // Mark button as active
  event.target.classList.add("tab-active");

  // Focus on the textarea if it's the invoice tab
  if (tabName === "enterInvoices") {
    setTimeout(() => {
      const textarea = document.getElementById("invoiceNumbersInput");
      if (textarea) textarea.focus();
    }, 0);
  }

  // Billing groups are fetched the first time the tab is opened
  if (tabName === "billingGroup" && !billingGroupsLoaded) {
    requestBillingGroups();
  }
};

/**
 * Ask FileMaker for the list of active billing groups
 */
function requestBillingGroups() {
  const tbody = document.getElementById("billingGroupListBody");
  if (tbody) {
    tbody.innerHTML = '<tr><td>Loading billing groups...</td></tr>';
  }

  const scriptParam = JSON.stringify({ mode: "billingGroupLookup" });

  if (window.FileMaker) {
    try {
      window.FileMaker.PerformScript("INV_G003 - Receive Payment", scriptParam);
    } catch (error) {
      console.error("Error calling FileMaker:", error);
      if (tbody) tbody.innerHTML = '<tr><td>Could not load billing groups.</td></tr>';
    }
  } else {
    console.log("FileMaker not available - Development mode. Script params:", scriptParam);
    if (tbody) tbody.innerHTML = '<tr><td>FileMaker not available.</td></tr>';
  }
}

/**
 * Function that FileMaker calls with the billing group list
 * Parameter: array of { id, name } objects, or a JSON string of the same
 */
window.displayBillingGroupModal = function (groupData) {
  console.log("Displaying billing groups with data:", groupData);

  if (typeof groupData === "string") {
    try {
      groupData = JSON.parse(groupData);
    } catch (e) {
      console.error("Failed to parse groupData as JSON:", e);
      showErrorModal("Error parsing billing group data. Check console.");
      return;
    }
  }

  if (typeof groupData === "object" && groupData !== null && !Array.isArray(groupData)) {
    if (Array.isArray(groupData.data)) {
      groupData = groupData.data;
    } else if (Array.isArray(groupData.billingGroups)) {
      groupData = groupData.billingGroups;
    } else if (Array.isArray(groupData.records)) {
      groupData = groupData.records;
    }
  }

  if (!Array.isArray(groupData)) {
    console.error("groupData is not an array:", groupData);
    showErrorModal("Billing group data must be an array.");
    return;
  }

  allBillingGroups = groupData
    .map((group) => ({
      id: group.id || group.__ID || "",
      name: group.name || "",
    }))
    .filter((group) => group.id);

  billingGroupsLoaded = true;
  renderBillingGroupList(allBillingGroups);
  updateBillingGroupCount();

  // The modal may already be open on another tab; make sure it is visible
  document.getElementById("customerModal").style.display = "flex";
};

/**
 * Render the billing group checklist
 */
function renderBillingGroupList(groups) {
  const tbody = document.getElementById("billingGroupListBody");
  if (!tbody) return;

  tbody.innerHTML = "";

  if (groups.length === 0) {
    tbody.innerHTML = '<tr><td>No billing groups found.</td></tr>';
    return;
  }

  groups.forEach((group) => {
    const row = document.createElement("tr");
    const checked = selectedBillingGroupIds.includes(group.id) ? "checked" : "";
    row.innerHTML = `
      <td>
        <label class="billing-group-label">
          <input
            type="checkbox"
            value="${escapeHtml(group.id)}"
            ${checked}
            onchange="toggleBillingGroup(this.value, this.checked)"
          />
          <span>${escapeHtml(group.name)}</span>
        </label>
      </td>
    `;
    tbody.appendChild(row);
  });
}

/**
 * Filter the billing group list
 */
window.filterBillingGroupList = function () {
  const filterInput = document.getElementById("billingGroupFilter");
  const filter = filterInput.value.toLowerCase();

  const filtered = allBillingGroups.filter((group) =>
    (group.name || "").toLowerCase().includes(filter)
  );

  renderBillingGroupList(filtered);
};

/**
 * Add or remove a billing group from the selection
 */
window.toggleBillingGroup = function (groupId, isChecked) {
  if (isChecked) {
    if (!selectedBillingGroupIds.includes(groupId)) {
      selectedBillingGroupIds.push(groupId);
    }
  } else {
    selectedBillingGroupIds = selectedBillingGroupIds.filter((id) => id !== groupId);
  }

  updateBillingGroupCount();
};

/**
 * Clear the billing group selection
 */
window.clearBillingGroupSelection = function () {
  selectedBillingGroupIds = [];
  const filterInput = document.getElementById("billingGroupFilter");
  if (filterInput) filterInput.value = "";
  renderBillingGroupList(allBillingGroups);
  updateBillingGroupCount();
};

/**
 * Show how many groups are currently selected
 */
function updateBillingGroupCount() {
  const label = document.getElementById("billingGroupCount");
  if (!label) return;

  const count = selectedBillingGroupIds.length;
  label.textContent =
    count === 0 ? "None selected" : count === 1 ? "1 group selected" : `${count} groups selected`;
}

/**
 * Load the invoices for every selected billing group
 */
window.loadBillingGroupInvoices = function () {
  if (selectedBillingGroupIds.length === 0) {
    showErrorModal("Please select at least one billing group.");
    return;
  }

  const names = allBillingGroups
    .filter((group) => selectedBillingGroupIds.includes(group.id))
    .map((group) => group.name);

  const label =
    names.length === 1 ? names[0] : `${names.length} Billing Groups`;

  selectedCustomer = {
    id: null,
    name: label,
    isBillingGroup: true,
    billingGroupIds: selectedBillingGroupIds.slice(),
  };

  document.getElementById("selectCustomerBtn").textContent = label;

  window.closeCustomerModal();

  const scriptParam = JSON.stringify({
    mode: "invoicesByBillingGroup",
    billingGroupIds: selectedBillingGroupIds,
  });

  if (window.FileMaker) {
    try {
      window.FileMaker.PerformScript("INV_G003 - Receive Payment", scriptParam);
    } catch (error) {
      console.error("Error calling FileMaker:", error);
      showErrorModal("Error fetching invoices. Check console.");
    }
  } else {
    console.log("FileMaker not available - Development mode. Script params:", scriptParam);
    alert("FileMaker not available. Check console for script parameters.");
  }
};

/**
 * Clear the invoice input textarea
 */
window.clearInvoiceInput = function () {
  document.getElementById("invoiceNumbersInput").value = "";
  document.getElementById("invoiceNumbersInput").focus();
};

/**
 * Parse invoice numbers from textarea (handles both comma-separated and newline-separated)
 */
function parseInvoiceNumbers(inputText) {
  if (!inputText) return [];

  // Split by both commas and newlines
  const lines = inputText.split(/[,\n]+/).map((line) => line.trim()).filter((line) => line.length > 0);

  // Remove duplicates and return
  return [...new Set(lines)];
}

/**
 * Submit invoice numbers and call FileMaker to fetch invoice data
 */
window.submitInvoiceNumbers = function () {
  const textarea = document.getElementById("invoiceNumbersInput");
  const input = textarea.value.trim();

  if (!input) {
    alert("Please enter at least one invoice number.");
    return;
  }

  const invoiceNumbers = parseInvoiceNumbers(input);

  if (invoiceNumbers.length === 0) {
    alert("No valid invoice numbers found.");
    return;
  }



  console.log("Submitting invoice numbers:", invoiceNumbers);

  // Set a temporary customer object for invoice display
  selectedCustomer = {
    id: "manual",
    name: "Manual Invoice Entry",
  };

  // Update button text
  const btn = document.getElementById("selectCustomerBtn");
  btn.textContent = `Manual Entry (${invoiceNumbers.length} invoices)`;

  window.closeCustomerModal();

  // Call FileMaker to fetch invoices for these invoice numbers
  const scriptParam = JSON.stringify({
    mode: "invoicesByNumber",
    invoiceNumbers: invoiceNumbers,
  });

  if (window.FileMaker) {
    try {
      window.FileMaker.PerformScript("INV_G003 - Receive Payment", scriptParam);
    } catch (error) {
      console.error("Error calling FileMaker:", error);
      alert("Error fetching invoices. Check console.");
    }
  } else {
    // Development mode
    console.log("FileMaker not available - Development mode. Script params:", scriptParam);
    alert("FileMaker not available. Check console for script parameters.");
  }
};
/**
 * Main function that FileMaker calls to load payment data
 * Parameter: Array of invoice objects or JSON string matching data.json structure
 * 
 * Usage from FileMaker:
 * window.loadPaymentData([
 *   { "Date": "10/23/2015", "InvoiceTotal": "88", "Payments": "88", "__kp_Invoice": "49451" },
 *   ...
 * ])
 * 
 * Or as a JSON string:
 * window.loadPaymentData(JSONString)
 */
window.loadPaymentData = function (invoiceData) {
  console.log("Raw invoiceData received:", invoiceData);
  console.log("Type of invoiceData:", typeof invoiceData);
  
  // If it's already an object or array, use it directly
  if (typeof invoiceData === 'object' && invoiceData !== null) {
    // It might be an object with a property containing the array
    if (Array.isArray(invoiceData)) {
      // It's already an array
    } else if (invoiceData.length !== undefined) {
      // It's array-like
    } else {
      // It might be an object with data nested inside
      console.log("invoiceData keys:", Object.keys(invoiceData));
      // Try to find the array in common properties
      if (Array.isArray(invoiceData.data)) {
        invoiceData = invoiceData.data;
      } else if (Array.isArray(invoiceData.invoices)) {
        invoiceData = invoiceData.invoices;
      } else if (Array.isArray(invoiceData.records)) {
        invoiceData = invoiceData.records;
      }
    }
  } else if (typeof invoiceData === 'string') {
    // Try to parse JSON string
    try {
      invoiceData = JSON.parse(invoiceData);
    } catch (e) {
      console.error("Failed to parse invoiceData as JSON:", e);
      console.error("String content:", invoiceData.substring(0, 200));
      alert("Error parsing invoice data. Check console for details.");
      return;
    }
  }
  
  // Ensure it's now an array
  if (!Array.isArray(invoiceData)) {
    console.error("invoiceData is not an array after processing:", invoiceData);
    alert("Invoice data must be an array. Got: " + typeof invoiceData);
    return;
  }
  
  // Validate that we have at least some invoice data
  if (invoiceData.length === 0) {
    console.warn("Invoice array is empty");
    showErrorModal("No invoices found for this customer.");
    // Reopen the customer modal after a short delay
    setTimeout(() => {
      document.getElementById("customerModal").style.display = "flex";
    }, 100);
    return;
  }
  
  const seenInvoiceNumbers = new Set();
  invoices = invoiceData
    .map((inv) => ({
      invoiceNumber: inv.__kp_Invoice,
      date: inv.Date,
      total: parseFloat(inv.InvoiceTotal) || 0,
      payments: parseFloat(inv.Payments) || 0,
      locationName: inv.LocationName || "",
      customerId: inv.CustomerId || "",
    }))
    // Overlapping billing groups can return the same invoice more than once
    .filter((inv) => {
      const key = String(inv.invoiceNumber);
      if (seenInvoiceNumbers.has(key)) return false;
      seenInvoiceNumbers.add(key);
      return true;
    });

  appliedAmounts = {};
  invoices.forEach((inv) => {
    appliedAmounts[inv.invoiceNumber] = 0;
  });

  renderInvoices();
  updateSectionVisibility();
  updateTotals();
};

/**
 * Render the invoices table
 */
function renderInvoices() {
  const tbody = document.getElementById("invoicesTableBody");
  tbody.innerHTML = "";

  invoices.forEach((invoice) => {
    const balance = invoice.total - invoice.payments;
    
    // Skip invoices with zero balance
    if (balance === 0) {
      return;
    }
    
    const row = document.createElement("tr");

    row.innerHTML = `
      <td>
        ${invoice.invoiceNumber}
        ${invoice.locationName ? `<div class="invoice-location">${escapeHtml(invoice.locationName)}</div>` : ""}
      </td>
      <td>${formatDate(invoice.date)}</td>
      <td>$${formatCurrency(invoice.total)}</td>
      <td>$${formatCurrency(invoice.payments)}</td>
      <td>$${formatCurrency(balance)}</td>
      <td>
        <input 
          type="number" 
          step="0.01" 
          min="0" 
          value="0.00"
          data-invoice="${invoice.invoiceNumber}"
          class="apply-amount-input"
          onfocus="autoFillApplyAmount(event)"
          onchange="handleApplyAmountChange(event)"
          placeholder="0.00"
        />
      </td>
      <td>
        <button 
          class="btn-small btn-add"
          onclick="openCreditModal('${invoice.invoiceNumber}')">
          Credit
        </button>
      </td>
    `;

    tbody.appendChild(row);
  });
}

/**
 * Auto-fill the apply amount with the invoice balance when focused
 */
window.autoFillApplyAmount = function (event) {
  const invoiceNumber = event.target.dataset.invoice;
  const invoice = invoices.find((inv) => inv.invoiceNumber === invoiceNumber);
  
  if (invoice) {
    const balance = invoice.total - invoice.payments;
    const paymentAmount = parseFloat(document.getElementById("paymentAmount").value) || 0;
    const totalApplied = Object.values(appliedAmounts).reduce((sum, val) => sum + val, 0);
    const difference = paymentAmount - totalApplied;
    
    // Use the smaller of balance or remaining difference, but never negative
    const amountToApply = Math.max(0, difference < balance ? difference : balance);
    event.target.value = formatCurrency(amountToApply);
    appliedAmounts[invoiceNumber] = amountToApply;
    
    // Remove existing color classes
    event.target.classList.remove('apply-amount-full', 'apply-amount-partial');
    
    // Add appropriate class based on amount vs balance
    if (amountToApply === balance && amountToApply > 0) {
      event.target.classList.add('apply-amount-full'); // Light green
    } else if (amountToApply > 0 && amountToApply < balance) {
      event.target.classList.add('apply-amount-partial'); // Light yellow
    }
    
    updateTotals();
  }
};

/**
 * Handle when an apply amount input changes
 */
window.handleApplyAmountChange = function (event) {
  const invoiceNumber = event.target.dataset.invoice;
  const amount = parseFloat(event.target.value) || 0;
  appliedAmounts[invoiceNumber] = Math.max(0, amount);
  
  // Find the invoice and get its balance
  const invoice = invoices.find((inv) => inv.invoiceNumber === invoiceNumber);
  if (invoice) {
    const balance = invoice.total - invoice.payments;
    
    // Remove existing color classes
    event.target.classList.remove('apply-amount-full', 'apply-amount-partial');
    
    // Add appropriate class based on amount vs balance
    if (amount === balance && amount > 0) {
      event.target.classList.add('apply-amount-full'); // Light green
    } else if (amount > 0 && amount < balance) {
      event.target.classList.add('apply-amount-partial'); // Light yellow
    }
  }
  
  updateTotals();
};

/**
 * Open the credit modal for a specific invoice
 */
window.openCreditModal = function (invoiceNumber) {
  const invoice = invoices.find((inv) => inv.invoiceNumber === invoiceNumber);
  if (!invoice) return;

  const balance = invoice.total - invoice.payments;
  const currentApplied = appliedAmounts[invoiceNumber] || 0;

  // Pre-populate amount with the current apply amount input value, fall back to balance
  const prefill = currentApplied > 0 ? currentApplied : balance;

  document.getElementById("creditModalTitle").textContent = `Apply Credit - Invoice #${invoiceNumber}`;
  document.getElementById("creditAmount").value = formatCurrency(prefill);
  document.getElementById("creditRecalculateTax").checked = false;
  document.getElementById("creditReason").value = "";

  // Store the invoice number on the modal so Apply Credit knows which invoice
  document.getElementById("creditModal").dataset.invoiceNumber = invoiceNumber;

  document.getElementById("creditModal").style.display = "flex";
  document.getElementById("creditAmount").focus();
};

/**
 * Close the credit modal
 */
window.closeCreditModal = function () {
  document.getElementById("creditModal").style.display = "none";
};

/**
 * Apply credit to the invoice - called when Apply Credit button is clicked
 */
window.applyCreditToInvoice = function () {
  const modal = document.getElementById("creditModal");
  const invoiceNumber = modal.dataset.invoiceNumber;
  const amount = parseFloat(document.getElementById("creditAmount").value);
  const recalculateTax = document.getElementById("creditRecalculateTax").checked;
  const reason = document.getElementById("creditReason").value.trim();

  if (!amount || amount <= 0) {
    showErrorModal("Please enter a valid credit amount.");
    return;
  }

  if (!reason) {
    showErrorModal("Please enter a credit reason.");
    return;
  }

  const invoice = invoices.find((inv) => inv.invoiceNumber === invoiceNumber);
  if (!invoice) {
    showErrorModal("Invoice not found.");
    return;
  }

  const balance = invoice.total - invoice.payments;
  if (amount > balance) {
    showErrorModal(`Credit amount cannot exceed the invoice balance of $${formatCurrency(balance)}.`);
    return;
  }

  const creditData = {
    mode: "applyCredit",
    customerId: selectedCustomer ? selectedCustomer.id : null,
    customerName: selectedCustomer ? selectedCustomer.name : null,
    invoiceNumber: invoiceNumber,
    creditAmount: amount,
    recalculateTax: recalculateTax,
    creditReason: reason,
  };

  console.log("Sending credit data to FileMaker:", creditData);

  // Close the credit modal and show processing
  closeCreditModal();
  showProcessingModal("Applying credit...");

  if (window.FileMaker) {
    try {
      window.FileMaker.PerformScript("INV_G003 - Receive Payment", JSON.stringify(creditData));
    } catch (error) {
      hideProcessingModal();
      console.error("Error calling FileMaker:", error);
      showErrorModal("Error applying credit. Check console for details.");
    }
  } else {
    // Development mode
    hideProcessingModal();
    console.log("FileMaker not available - Development mode");
    showCreditSuccessModal({ message: "Credit applied successfully (dev mode)." });
  }
};

/**
 * Called by FileMaker when credit processing is complete - shows success modal
 * Parameter format: { message: "Credit applied successfully." }
 */
window.showCreditSuccessModal = function (result) {
  hideProcessingModal();

  if (typeof result === "string") {
    try {
      result = JSON.parse(result);
    } catch (e) {
      console.error("Failed to parse credit result as JSON:", e);
    }
  }

  const message = (result && result.message) ? result.message : "Credit applied successfully.";
  document.getElementById("creditSuccessMessage").textContent = message;
  document.getElementById("creditSuccessModal").style.display = "flex";
};

/**
 * Close the credit success modal
 */
window.closeCreditSuccessModal = function () {
  document.getElementById("creditSuccessModal").style.display = "none";
};

/**
 * Apply payment to an invoice (legacy - kept for backward compatibility)
 */
window.applyPaymentToInvoice = function (invoiceNumber) {
  const invoice = invoices.find((inv) => inv.invoiceNumber === invoiceNumber);
  const appliedAmount = appliedAmounts[invoiceNumber] || 0;

  if (appliedAmount <= 0) {
    alert("Please enter an amount to apply.");
    return;
  }

  const balance = invoice.total - invoice.payments;
  if (appliedAmount > balance) {
    alert(
      `Cannot apply $${formatCurrency(appliedAmount)} to this invoice. Outstanding balance is $${formatCurrency(balance)}`
    );
    return;
  }

  // Build credit object with mode and relevant information
  const creditData = {
    mode: "credit",
    paymentDate: document.getElementById("paymentDate").value,
    paymentAmount: parseFloat(document.getElementById("paymentAmount").value) || 0,
    paymentType: document.getElementById("paymentType").value,
    checkNumber: document.getElementById("checkNumber").value || null,
    checkDate: document.getElementById("checkDate").value || null,
    customerId: selectedCustomer ? selectedCustomer.id : null,
    customerName: selectedCustomer ? selectedCustomer.name : null,
    invoiceNumber: invoiceNumber,
    appliedAmount: appliedAmount,
  };

  console.log("Sending credit data to FileMaker:", creditData);

  // Show processing modal
  showProcessingModal("Processing credit...");

  // Call FileMaker if available
  if (window.FileMaker) {
    try {
      window.FileMaker.PerformScript("INV_G003 - Receive Payment", JSON.stringify(creditData));
    } catch (error) {
      hideProcessingModal();
      console.error("Error calling FileMaker:", error);
      showErrorModal("Error processing credit. Check console for details.");
    }
  } else {
    // Development mode - simulate success
    hideProcessingModal();
    console.log("FileMaker not available - Development mode");
    alert("Credit data logged to console (FileMaker not available)");
    invoice.payments += appliedAmount;
    appliedAmounts[invoiceNumber] = 0;
    renderInvoices();
    updateTotals();
  }
};

/**
 * Update all totals and summary calculations
 */
function updateTotals() {
  let totalInvoiceAmount = 0;
  let totalPayments = 0;
  let totalApplied = 0;

  invoices.forEach((invoice) => {
    totalInvoiceAmount += invoice.total;
    totalPayments += invoice.payments;
    totalApplied += appliedAmounts[invoice.invoiceNumber] || 0;
  });

  const paymentAmountInput = document.getElementById("paymentAmount");
  const paymentAmount = parseFloat(paymentAmountInput.value) || 0;
  const difference = paymentAmount - totalApplied;

  // Update totals row
  document.getElementById("totalInvoiceAmount").textContent = `$${formatCurrency(totalInvoiceAmount)}`;
  document.getElementById("totalPayments").textContent = `$${formatCurrency(totalPayments)}`;
  document.getElementById("totalBalance").textContent = `$${formatCurrency(totalInvoiceAmount - totalPayments)}`;
  document.getElementById("totalApplied").textContent = `$${formatCurrency(totalApplied)}`;

  // Update summary section
  document.getElementById("summaryPaymentAmount").textContent = `$${formatCurrency(paymentAmount)}`;
  document.getElementById("summaryAppliedAmount").textContent = `$${formatCurrency(totalApplied)}`;
  document.getElementById("summaryDifference").textContent = `$${formatCurrency(Math.abs(difference))}`;

  // Update difference color based on positive/negative (red for positive, black for zero, green for negative)
  const diffElement = document.getElementById("summaryDifference").parentElement;
  if (difference > 0) {
    diffElement.classList.add("highlight");
  } else {
    diffElement.classList.remove("highlight");
  }
}

/**
 * Submit payment data back to FileMaker
 */
window.submitPayments = function () {
  // Validate required fields
  const paymentDate = document.getElementById("paymentDate").value;
  const paymentAmount = parseFloat(document.getElementById("paymentAmount").value);
  const paymentType = document.getElementById("paymentType").value;

  if (!paymentDate || !paymentAmount || !paymentType) {
    showErrorModal("Please fill in all required payment fields.");
    return;
  }

  if (!selectedCustomer) {
    showErrorModal("Please select a customer first.");
    return;
  }

  if (invoices.length === 0) {
    showErrorModal("No invoices to process.");
    return;
  }

  // Check if any amounts are applied
  const totalApplied = Object.values(appliedAmounts).reduce((sum, val) => sum + val, 0);
  if (totalApplied === 0) {
    showErrorModal("Please apply at least one payment to an invoice.");
    return;
  }

  // Check if payment amount equals applied amount
  const difference = paymentAmount - totalApplied;
  if (Math.abs(difference) > 0.01) { // Allow for small floating point differences
    showErrorModal("The payment does not equal the sum applied amount on the selected invoice(s).");
    return;
  }

  // Build payment object with mode
  const paymentData = {
    mode: "submit",
    paymentDate: paymentDate,
    paymentAmount: paymentAmount,
    paymentType: paymentType,
    checkNumber: document.getElementById("checkNumber").value || null,
    checkDate: document.getElementById("checkDate").value || null,
    customerId: selectedCustomer ? selectedCustomer.id : null,
    customerName: selectedCustomer ? selectedCustomer.name : null,
    appliedPayments: invoices.map((invoice) => ({
      invoiceNumber: invoice.invoiceNumber,
      appliedAmount: appliedAmounts[invoice.invoiceNumber] || 0,
    })),
  };

  console.log("Submitting payment data:", paymentData);

  // Show processing modal
  showProcessingModal("Processing payment...");

  // Call FileMaker if available
  if (window.FileMaker) {
    try {
      window.FileMaker.PerformScript("INV_G003 - Receive Payment", JSON.stringify(paymentData));
    } catch (error) {
      hideProcessingModal();
      console.error("Error calling FileMaker:", error);
      showErrorModal("Error submitting payment. Check console for details.");
    }
  } else {
    // Development mode - simulate success
    hideProcessingModal();
    console.log("FileMaker not available - Development mode");
    alert("Payment data logged to console (FileMaker not available)");
    resetForm();
  }
};

/**
 * Charge credit card - shows credit card input modal
 */
window.chargeCC = function () {
  // Validate required fields
  const paymentDate = document.getElementById("paymentDate").value;
  const paymentAmount = parseFloat(document.getElementById("paymentAmount").value);
  const paymentType = document.getElementById("paymentType").value;

  if (!paymentDate || !paymentAmount || !paymentType) {
    showErrorModal("Please fill in all required payment fields.");
    return;
  }

  if (!selectedCustomer) {
    showErrorModal("Please select a customer first.");
    return;
  }

  // A card charge is a single CardConnect transaction against one customer,
  // but a billing group can span several. Submit Payment handles that case.
  if (selectedCustomer.isBillingGroup) {
    showErrorModal(
      "A billing group can cover more than one customer, so it cannot be paid with a single card charge. Use Submit Payment, or select the customer directly."
    );
    return;
  }

  if (invoices.length === 0) {
    showErrorModal("No invoices to process.");
    return;
  }

  // Check if any amounts are applied
  const totalApplied = Object.values(appliedAmounts).reduce((sum, val) => sum + val, 0);
  if (totalApplied === 0) {
    showErrorModal("Please apply at least one payment to an invoice.");
    return;
  }

  // Check if payment amount equals applied amount
  const difference = paymentAmount - totalApplied;
  if (Math.abs(difference) > 0.01) { // Allow for small floating point differences
    showErrorModal("The payment does not equal the sum applied amount on the selected invoice(s).");
    return;
  }

  // Show credit card modal with payment amount
  document.getElementById("cardPaymentAmount").value = `$${formatCurrency(paymentAmount)}`;
  document.getElementById("cardholderName").value = "";
  document.getElementById("cardNumber").value = "";
  document.getElementById("cardExpire").value = "";
  document.getElementById("cardCVV").value = "";

  document.getElementById("creditCardModal").style.display = "flex";
  document.getElementById("cardholderName").focus();
};

/**
 * Close credit card modal
 */
window.closeCreditCardModal = function () {
  document.getElementById("creditCardModal").style.display = "none";
};

/**
 * Process credit card payment with card details
 */
window.processCreditCardPayment = function () {
  const cardholderName = document.getElementById("cardholderName").value.trim();
  const cardNumber = document.getElementById("cardNumber").value.trim();
  const cardExpire = document.getElementById("cardExpire").value.trim();
  const cardCVV = document.getElementById("cardCVV").value.trim();

  // Validation
  if (!cardholderName) {
    showErrorModal("Please enter cardholder name.");
    return;
  }

  if (!cardNumber || cardNumber.length < 13) {
    showErrorModal("Please enter a valid card number.");
    return;
  }

  if (!cardExpire || cardExpire.length !== 4 || !/^\d{4}$/.test(cardExpire)) {
    showErrorModal("Please enter expiration date in MMYY format.");
    return;
  }

  if (!cardCVV || cardCVV.length < 3) {
    showErrorModal("Please enter a valid CVV.");
    return;
  }

  const paymentDate = document.getElementById("paymentDate").value;
  const paymentAmount = parseFloat(document.getElementById("paymentAmount").value);
  const paymentType = document.getElementById("paymentType").value;
  const totalApplied = Object.values(appliedAmounts).reduce((sum, val) => sum + val, 0);

  // Build payment object with credit card details
  const paymentData = {
    mode: "chargeCC",
    paymentDate: paymentDate,
    paymentAmount: paymentAmount,
    paymentType: paymentType,
    checkNumber: document.getElementById("checkNumber").value || null,
    checkDate: document.getElementById("checkDate").value || null,
    customerId: selectedCustomer ? selectedCustomer.id : null,
    customerName: selectedCustomer ? selectedCustomer.name : null,
    cardholderName: cardholderName,
    cardNumber: cardNumber,
    cardExpire: cardExpire,
    cardCVV: cardCVV,
    appliedPayments: invoices.map((invoice) => ({
      invoiceNumber: invoice.invoiceNumber,
      appliedAmount: appliedAmounts[invoice.invoiceNumber] || 0,
    })),
  };

  console.log("Charging credit card with data:", paymentData);

  // Close credit card modal and show processing
  closeCreditCardModal();
  showProcessingModal("Processing credit card charge...");

  // Call FileMaker if available
  if (window.FileMaker) {
    try {
      window.FileMaker.PerformScript("INV_G003 - Receive Payment", JSON.stringify(paymentData));
    } catch (error) {
      hideProcessingModal();
      console.error("Error calling FileMaker:", error);
      showErrorModal("Error processing credit card charge. Check console for details.");
    }
  } else {
    // Development mode - simulate success
    hideProcessingModal();
    console.log("FileMaker not available - Development mode");
    alert("Charge CC data logged to console (FileMaker not available)");
  }
};

/**
 * Reset the form to initial state
 */
window.resetForm = function () {
  const today = new Date().toISOString().split("T")[0];
  document.getElementById("paymentDate").value = today;
  document.getElementById("paymentAmount").value = "";
  document.getElementById("paymentType").value = "";
  document.getElementById("checkNumber").value = "";
  document.getElementById("checkDate").value = "";

  selectedCustomer = null;
  selectedBillingGroupIds = [];
  const billingGroupFilter = document.getElementById("billingGroupFilter");
  if (billingGroupFilter) billingGroupFilter.value = "";
  if (allBillingGroups.length > 0) {
    renderBillingGroupList(allBillingGroups);
    updateBillingGroupCount();
  }
  document.getElementById("selectCustomerBtn").textContent = "Select Customer/Invoices";

  // Clear invoices and hide sections
  invoices = [];
  appliedAmounts = {};
  
  const tableBody = document.getElementById("invoicesTableBody");
  if (tableBody) {
    tableBody.innerHTML = "";
  }

  updateSectionVisibility();
  updateTotals();
}

/**
 * Utility: Format currency values
 */
/**
 * Escape text that gets interpolated into innerHTML
 */
function escapeHtml(value) {
  return String(value == null ? "" : value).replace(
    /[&<>"']/g,
    (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch])
  );
}

function formatCurrency(value) {
  return parseFloat(value).toFixed(2);
}

/**
 * Utility: Format date from M/D/YYYY or other formats
 */
function formatDate(dateStr) {
  if (!dateStr) return "";
  try {
    const date = new Date(dateStr);
    return date.toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  } catch {
    return dateStr;
  }
}

// Listen for payment amount changes to update totals
document.addEventListener("DOMContentLoaded", function () {
  const paymentAmountInput = document.getElementById("paymentAmount");
  if (paymentAmountInput) {
    paymentAmountInput.addEventListener("change", updateTotals);
    paymentAmountInput.addEventListener("input", updateTotals);
  }

  // Set today's date as default
  const paymentDateInput = document.getElementById("paymentDate");
  if (paymentDateInput) {
    const today = new Date().toISOString().split("T")[0];
    paymentDateInput.value = today;
  }

  // Show check fields only when "Check" is selected
  const paymentTypeSelect = document.getElementById("paymentType");
  const checkNumberField = document.getElementById("checkNumber").parentElement;
  const checkDateField = document.getElementById("checkDate").parentElement;

  // Hide check fields by default
  checkNumberField.style.display = "none";
  checkDateField.style.display = "none";

  if (paymentTypeSelect) {
    paymentTypeSelect.addEventListener("change", function () {
      if (this.value === "Check") {
        checkNumberField.style.display = "flex";
        checkDateField.style.display = "flex";
      } else {
        checkNumberField.style.display = "none";
        checkDateField.style.display = "none";
      }
    });
  }

  // Close modal when clicking outside of it
  const modal = document.getElementById("customerModal");
  if (modal) {
    window.addEventListener("click", function (event) {
      if (event.target === modal) {
        closeCustomerModal();
      }
    });
  }

  // Hide Payment Information and Invoices sections on initial load
  updateSectionVisibility();

  // Wait for FileMaker to be available, then automatically open customer selector
  function waitForFileMakerAndOpenCustomerLookup() {
    if (window.FileMaker) {
      openCustomerLookup();
    } else {
      // Try again in 100ms
      setTimeout(waitForFileMakerAndOpenCustomerLookup, 100);
    }
  }
  
  waitForFileMakerAndOpenCustomerLookup();
});