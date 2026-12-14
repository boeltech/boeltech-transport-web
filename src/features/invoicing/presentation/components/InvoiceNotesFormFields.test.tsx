import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useForm } from "react-hook-form";
import { InvoiceNotesFormFields } from "./InvoiceNotesFormFields";
import { invoicingCopy } from "../copy/invoicingCopy";

const copy = invoicingCopy.label;

function Harness() {
  const { control } = useForm({
    defaultValues: { notes: "", customer_notes: "" },
  });
  return <InvoiceNotesFormFields control={control} idPrefix="test" />;
}

describe("InvoiceNotesFormFields", () => {
  it("renders both channels with PRD copy and counters", async () => {
    const user = userEvent.setup();
    render(<Harness />);

    expect(screen.getByLabelText(copy.notesField)).toBeInTheDocument();
    expect(screen.getByLabelText(copy.customerNotesField)).toBeInTheDocument();
    expect(screen.getByText(copy.notesDescription)).toBeInTheDocument();
    expect(screen.getByText(copy.customerNotesDescription)).toBeInTheDocument();
    expect(screen.getAllByText("0/500")).toHaveLength(2);

    await user.type(screen.getByLabelText(copy.notesField), "abc");
    expect(screen.getByText("3/500")).toBeInTheDocument();
  });
});
