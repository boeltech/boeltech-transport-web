import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  financePaymentsApi,
  mapDuplicatePaymentNotice,
  mapOpenPpdPagination,
  mapOpenPpdSummary,
  mapRepExceptionItem,
  mapRepStatusItem,
} from "./financePaymentsApi";

const { getMock, postMock } = vi.hoisted(() => ({
  getMock: vi.fn(),
  postMock: vi.fn(),
}));

vi.mock("@shared/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@shared/api")>();
  return {
    ...actual,
    apiClient: {
      get: getMock,
      post: postMock,
    },
  };
});

describe("mapOpenPpdPagination", () => {
  it("maps total_pages to totalPages", () => {
    expect(
      mapOpenPpdPagination({
        page: 2,
        limit: 50,
        total: 80,
        total_pages: 2,
      }),
    ).toEqual({
      page: 2,
      limit: 50,
      total: 80,
      totalPages: 2,
    });
  });

  it("accepts camelCase totalPages from interceptors", () => {
    expect(
      mapOpenPpdPagination({
        page: 1,
        limit: 50,
        total: 12,
        totalPages: 1,
      }),
    ).toEqual({
      page: 1,
      limit: 50,
      total: 12,
      totalPages: 1,
    });
  });
});

describe("mapOpenPpdSummary", () => {
  it("maps snake_case and camelCase summary payloads", () => {
    expect(
      mapOpenPpdSummary({
        open: 1,
        partial: 2,
        rep_exceptions: 3,
        total_balance: 10.5,
      }),
    ).toEqual({
      open: 1,
      partial: 2,
      repExceptions: 3,
      totalBalance: 10.5,
    });
    expect(
      mapOpenPpdSummary({
        open: 1,
        partial: 2,
        repExceptions: 3,
        totalBalance: 10.5,
      }),
    ).toEqual({
      open: 1,
      partial: 2,
      repExceptions: 3,
      totalBalance: 10.5,
    });
  });
});

describe("financePaymentsApi.getOpenPpdInvoices", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("lists the global queue without receiver_rfc and maps pagination", async () => {
    getMock.mockResolvedValue({
      data: [
        {
          id: "inv-1",
          serie: "A",
          folio: 1,
          receiver_rfc: "XAXX010101000",
          receiver_name: "Cliente Demo",
          issued_at: "2026-07-01T12:00:00.000Z",
          payment_method: "PPD",
          total: 1160,
          balance_due: 1160,
          trip_codes: ["T-001"],
          status: "stamped",
        },
      ],
      pagination: {
        page: 1,
        limit: 50,
        total: 51,
        total_pages: 2,
      },
    });

    const result = await financePaymentsApi.getOpenPpdInvoices({
      page: 1,
      limit: 50,
      cobrosBucket: "open",
    });

    expect(getMock).toHaveBeenCalledWith(
      "/finance/open-ppd-invoices?page=1&limit=50&cobros_bucket=open",
    );
    expect(result.pagination).toEqual({
      page: 1,
      limit: 50,
      total: 51,
      totalPages: 2,
    });
    expect(result.data[0]?.receiverRfc).toBe("XAXX010101000");
  });

  it("passes optional receiver_rfc and search", async () => {
    getMock.mockResolvedValue({
      data: [],
      pagination: { page: 1, limit: 50, total: 0, total_pages: 1 },
    });

    await financePaymentsApi.getOpenPpdInvoices({
      receiverRfc: "XAXX010101000",
      search: "Cliente",
      cobrosBucket: "partial",
      page: 2,
      limit: 25,
    });

    expect(getMock).toHaveBeenCalledWith(
      "/finance/open-ppd-invoices?page=2&limit=25&receiver_rfc=XAXX010101000&search=Cliente&cobros_bucket=partial",
    );
  });
});

describe("financePaymentsApi.getOpenPpdSummary", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("maps summary snake_case without overdue", async () => {
    getMock.mockResolvedValue({
      data: {
        open: 42,
        partial: 7,
        rep_exceptions: 3,
        total_balance: 125000.5,
      },
    });

    const result = await financePaymentsApi.getOpenPpdSummary();

    expect(getMock).toHaveBeenCalledWith("/finance/open-ppd-summary");
    expect(result).toEqual({
      open: 42,
      partial: 7,
      repExceptions: 3,
      totalBalance: 125000.5,
    });
  });
});

const RAW_CORRECTION = {
  id: "corr-1",
  state: "rejected",
  original_uuid: "11111111-aaaa",
  original_stamped_at: "2026-12-20T17:00:00.000Z",
  substitute_uuid: "22222222-bbbb",
  motivo: "01",
  sat_message: "Solicitud rechazada",
  requested_at: "2026-12-25T18:05:00.000Z",
  last_checked_at: "2026-12-26T00:05:00.000Z",
  next_check_at: null,
  cancelled_at: null,
  blocks_next: false,
  can_resend: true,
  resend_block_code: null,
  resend_available_at: null,
  can_check_sat: true,
  created_at: "2026-12-25T18:00:00.000Z",
};

describe("mapRepStatusItem / getRepStatusByIds", () => {
  it("lee la corrección del complemento; sin los campos queda sin corrección", () => {
    const base = { payment_id: "pay-6", rep_status: "stamped", invoices: [] };
    expect(
      mapRepStatusItem({
        ...base,
        rep_correction: RAW_CORRECTION,
        rep_sat_check_available: false,
      }),
    ).toMatchObject({
      repCorrection: {
        state: "rejected",
        originalUuid: "11111111-aaaa",
        substituteUuid: "22222222-bbbb",
        lastCheckedAt: "2026-12-26T00:05:00.000Z",
        blocksNext: false,
        canResend: true,
        canCheckSat: true,
      },
      repSatCheckAvailable: false,
    });
    expect(mapRepStatusItem(base)).toMatchObject({
      repCorrection: null,
      repSatCheckAvailable: false,
    });
    expect(
      mapRepStatusItem({
        ...base,
        rep_correction: { ...RAW_CORRECTION, state: "estado_nuevo" },
      }).repCorrection,
    ).toBeNull();
  });

  it("maps snake_case rep-status payload to camelCase", () => {
    const item = mapRepStatusItem({
      payment_id: "pay-1",
      rep_status: "pending",
      rep_attempts: 2,
      rep_last_error: null,
      rep_cfdi_uuid: null,
      rep_stamped_at: null,
      rep_next_attempt_at: "2026-10-10T18:00:00.000Z",
      wait_reason: "retry_scheduled",
      rep_error_kind: null,
      invoices: [
        { id: "inv-1", serie: "A", folio: 10, amount: 1160 },
      ],
    });
    expect(item.paymentId).toBe("pay-1");
    expect(item.waitReason).toBe("retry_scheduled");
    expect(item.repErrorKind).toBeNull();
    expect(item.invoices[0]?.folio).toBe(10);
  });

  it("lee payment_time con la hora del pago; sin la hora queda nula", () => {
    const raw = {
      payment_id: "pay-5",
      rep_status: "pending",
      wait_reason: "payment_time",
      invoices: [],
    };
    expect(mapRepStatusItem({ ...raw, payment_time: "12:00:00" })).toMatchObject({
      waitReason: "payment_time",
      paymentTime: "12:00:00",
    });
    expect(mapRepStatusItem(raw).paymentTime).toBeNull();
  });

  it("maps pac_clock / quota wait_reason and permanent rep_error_kind", () => {
    const clock = mapRepStatusItem({
      payment_id: "pay-2",
      rep_status: "pending",
      wait_reason: "pac_clock",
      rep_error_kind: null,
      invoices: [],
    });
    expect(clock.waitReason).toBe("pac_clock");

    const quota = mapRepStatusItem({
      payment_id: "pay-3",
      rep_status: "pending",
      wait_reason: "quota",
      rep_error_kind: "quota",
      invoices: [],
    });
    expect(quota.waitReason).toBe("quota");
    expect(quota.repErrorKind).toBe("quota");

    const permanent = mapRepStatusItem({
      payment_id: "pay-4",
      rep_status: "failed",
      wait_reason: null,
      rep_error_kind: "permanent",
      invoices: [],
    });
    expect(permanent.repErrorKind).toBe("permanent");
  });

  it("calls GET /finance/payments/rep-status with comma-separated ids", async () => {
    getMock.mockResolvedValue({
      data: [
        {
          payment_id: "pay-1",
          rep_status: "stamped",
          rep_attempts: 1,
          rep_last_error: null,
          rep_cfdi_uuid: "uuid-1",
          rep_stamped_at: "2026-10-10T12:00:00.000Z",
          rep_next_attempt_at: null,
          wait_reason: null,
          invoices: [],
        },
      ],
    });

    const result = await financePaymentsApi.getRepStatusByIds([
      "pay-1",
      "pay-2",
    ]);

    expect(getMock).toHaveBeenCalledWith(
      "/finance/payments/rep-status?ids=pay-1%2Cpay-2",
    );
    expect(result[0]?.repStatus).toBe("stamped");
  });
});

describe("mapRepExceptionItem / getRepExceptions", () => {
  it("lee la corrección y el permiso de reintento; con un api anterior quedan vacíos", () => {
    const base = { payment_id: "pay-1", rep_status: "pending", allocations: [] };
    expect(
      mapRepExceptionItem({
        ...base,
        rep_correction: { ...RAW_CORRECTION, state: "in_process", confirmation_required: true },
        can_retry_rep: false,
        rep_retry_block_code: "REP_STAMP_UNCONFIRMED",
        rep_sat_check_available: false,
      }),
    ).toMatchObject({
      repCorrection: { state: "in_process", confirmationRequired: true },
      canRetryRep: false,
      repRetryBlockCode: "REP_STAMP_UNCONFIRMED",
    });
    expect(mapRepExceptionItem(base)).toMatchObject({
      repCorrection: null,
      canRetryRep: null,
      repRetryBlockCode: null,
    });
  });

  it("maps snake_case allocations and deadline without using invoice_id as Pagado", () => {
    const item = mapRepExceptionItem({
      payment_id: "pay-1",
      payment_date: "2026-06-08",
      amount: 1500,
      amount_mxn: 1500,
      payment_form: "03",
      receiver_rfc: "XAXX010101000",
      receiver_name: "Cliente Demo",
      rep_status: "failed",
      rep_cfdi_uuid: null,
      rep_last_error: "PAC timeout",
      allocations: [
        {
          ingress_invoice_id: "inv-2",
          amount: 1500,
          serie: "A",
          folio: 21,
        },
      ],
      deadline_date: "2026-07-05",
      deadline_status: "overdue",
      days_until_deadline: -13,
    });
    expect(item.paymentId).toBe("pay-1");
    expect(item.repStatus).toBe("failed");
    expect(item.deadlineStatus).toBe("overdue");
    expect(item.allocations[0]?.ingressInvoiceId).toBe("inv-2");
    expect(item.allocations[0]?.folio).toBe(21);
  });

  it("calls GET /finance/payments/rep-exceptions with optional RFC", async () => {
    getMock.mockResolvedValue({
      data: [],
      pagination: { page: 1, limit: 25, total: 0, total_pages: 1 },
    });

    const result = await financePaymentsApi.getRepExceptions({
      page: 1,
      limit: 25,
      receiverRfc: "XAXX010101000",
    });

    expect(getMock).toHaveBeenCalledWith(
      "/finance/payments/rep-exceptions?page=1&limit=25&receiver_rfc=XAXX010101000",
    );
    expect(result.pagination.total).toBe(0);
  });
});

describe("registerPayment", () => {
  beforeEach(() => {
    postMock.mockReset();
  });

  it("incluye idempotency_key en el body cuando viene en el payload", async () => {
    postMock.mockResolvedValue({
      data: {
        id: "pay-1",
        invoice_id: "inv-1",
        amount: 1000,
        currency: "MXN",
        exchange_rate: 1,
        amount_mxn: 1000,
        payment_date: "2026-11-23",
        payment_time: "12:00:00",
        payment_form: "03",
        created_at: "2026-11-23T18:00:00.000Z",
        rep_status: "pending",
      },
    });

    await financePaymentsApi.registerPayment({
      receiverRfc: "XAXX010101000",
      amount: 1000,
      paymentDate: "2026-11-23",
      paymentForm: "03",
      idempotencyKey: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
      allocations: [{ ingressInvoiceId: "inv-1", amount: 1000 }],
    });

    expect(postMock).toHaveBeenCalledWith(
      "/finance/payments",
      expect.objectContaining({
        receiver_rfc: "XAXX010101000",
        amount: 1000,
        idempotency_key: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
        allocations: [{ ingress_invoice_id: "inv-1", amount: 1000 }],
        confirmed_duplicate_payment_ids: [],
      }),
    );
  });

  it("manda los cobros iguales que la persona confirmó", async () => {
    postMock.mockResolvedValue({ data: { id: "pay-1" } });
    await financePaymentsApi.registerPayment({
      receiverRfc: "XAXX010101000",
      amount: 1000,
      paymentDate: "2026-11-23",
      paymentForm: "03",
      confirmedDuplicatePaymentIds: ["p-1", "p-2"],
      allocations: [{ ingressInvoiceId: "inv-1", amount: 1000 }],
    });
    expect(postMock.mock.calls[0]?.[1]).toMatchObject({
      confirmed_duplicate_payment_ids: ["p-1", "p-2"],
    });
  });

  it("lee el aviso de cobro repetido y lo descarta si no trae ids", () => {
    const raw = {
      id: "p-1",
      invoices: [{ invoice_id: "inv-1", label: "A-81", amount: 5000 }],
      payment_date: "2026-12-28",
      payment_form: "03",
      payment_form_name: null,
      reference: null,
      created_by_name: null,
      created_at: "2026-12-28T19:11:00.000Z",
    };
    expect(
      mapDuplicatePaymentNotice({
        duplicate_payment_ids: ["p-1", "p-0"],
        total: 2,
        payments: [raw],
      }),
    ).toEqual({
      paymentIds: ["p-1", "p-0"],
      total: 2,
      payments: [
        {
          id: "p-1",
          invoices: [{ invoiceId: "inv-1", label: "A-81", amount: 5000 }],
          paymentDate: "2026-12-28",
          paymentForm: "03",
          paymentFormName: null,
          reference: null,
          createdByName: null,
          createdAt: "2026-12-28T19:11:00.000Z",
        },
      ],
    });
    expect(mapDuplicatePaymentNotice({ payments: [raw] })).toBeNull();
    expect(mapDuplicatePaymentNotice(undefined)).toBeNull();
  });

  it("omite idempotency_key si no viene en el payload", async () => {
    postMock.mockResolvedValue({
      data: {
        id: "pay-2",
        invoice_id: "inv-1",
        amount: 500,
        currency: "MXN",
        exchange_rate: 1,
        amount_mxn: 500,
        payment_date: "2026-11-23",
        payment_time: "12:00:00",
        payment_form: "03",
        created_at: "2026-11-23T18:00:00.000Z",
        rep_status: "pending",
      },
    });

    await financePaymentsApi.registerPayment({
      receiverRfc: "XAXX010101000",
      amount: 500,
      paymentDate: "2026-11-23",
      paymentForm: "03",
      allocations: [{ ingressInvoiceId: "inv-1", amount: 500 }],
    });

    const body = postMock.mock.calls[0]?.[1] as Record<string, unknown>;
    expect(body).not.toHaveProperty("idempotency_key");
  });
});
