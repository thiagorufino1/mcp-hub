import { defaultGenerativeUILibrary as all } from "@assistant-ui/generative-ui/react";
import { z } from "zod";

// The library drops a prop its own schema rejects when another component accepts it, and Badge
// also has "variant". Without the two extra values here, "pie" and "donut" never reach the chart.
export const chartProperties = (all.Chart.properties as z.ZodObject).extend({
  variant: z.enum(["bar", "line", "area", "pie", "donut"]).optional(),
});
