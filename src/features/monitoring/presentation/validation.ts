import { z } from "zod";
import { GPS_DEVICE_MODELS } from "../domain";
import { monitoringCopy } from "./copy/monitoringCopy";

const copy = monitoringCopy.linkSheet;

export const linkGpsDeviceSchema = z.object({
  imei: z
    .string({ error: copy.imeiRequired })
    .trim()
    .min(1, copy.imeiRequired)
    .regex(/^\d{15}$/, copy.imeiInvalid),
  deviceModel: z.enum(GPS_DEVICE_MODELS, { error: copy.modelRequired }),
});

export type LinkGpsDeviceFormValues = z.infer<typeof linkGpsDeviceSchema>;
