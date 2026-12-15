window.APP_CONFIG = {
  APPS_SCRIPT_URL: "https://script.google.com/macros/s/AKfycbxWQ6IusmmTe0bW8-YxPCvgXHXn_yQhFuuDwVcDZaVIgoyBqr0tc7QSDdYvMnC6B1CX/exec",
  DEFAULT_PROFILE: {
    // Profile 1: Cash Memo / Estimate / Delivery Challan Header
    companyName: "BASTAWALA BEARING STORES",
    companySub: "BHAVNAGAR - 364001 • INDUSTRIAL BEARINGS & COMPONENTS",
    companyPhone: "",
    companyAddress: "Bhavnagar - 364001, Gujarat",
    upiId: "bastawala@kotakbank",
    upiPayee: "MOHAMMAD ZAID BASTAWALA",
    footerNote: "Thank you for your business!",

    // Profile 2: Separate GST Tax Invoice Header (Can have different Firm Name, GSTIN, Address, Bank/UPI)
    gstCompanyName: "BASTAWALA BEARING STORES",
    gstCompanySub: "AUTHORIZED INDUSTRIAL BEARING SUPPLIERS • BHAVNAGAR - 364001",
    gstCompanyAddress: "Shop / Plot Address, Bhavnagar - 364001, Gujarat",
    gstCompanyPhone: "",
    gstCompanyGstin: "",
    gstStateCode: "24-Gujarat",
    gstBankDetails: "",
    gstUpiId: "bastawala@kotakbank",
    gstUpiPayee: "MOHAMMAD ZAID BASTAWALA",
    gstFooterNote: "Subject to Bhavnagar Jurisdiction • Certified that particulars given above are true and correct.",

    defaultHsn: "8482"
  },
  FULL_PAGE_ROWS: 13,
  STORAGE_KEYS: {
    MEMOS: "bastawalaCashMemoArchive_v2",
    CATALOG: "bastawalaBearingCatalog_v2",
    CUSTOMERS: "bastawalaCustomers_v2",
    EXPENSES: "bastawalaExpenses_v2",
    LOGS: "bastawalaAuditLogs_v3",
    SETTINGS: "bastawalaStudioSettings_v4",
    SIGNATURE: "bastawalaInvoiceSignature",
    CUSTOM_QR: "bastawalaCustomQr",
    PIN: "bastawalaStudioSecretPin"
  }
};
