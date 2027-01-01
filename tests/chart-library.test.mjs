import assert from "node:assert/strict";
import test from "node:test";
import { defaultGenerativeUILibrary as all, renderGenerativeUI } from "@assistant-ui/generative-ui/react";

import { chartProperties } from "../src/lib/chart-library.ts";

for (const variant of ["bar", "pie", "donut"]) {
  test(`the ${variant} variant reaches the chart`, () => {
    let seen;
    // Badge also has a "variant" prop: the library drops a value that only another component accepts.
    const library = { Badge: all.Badge, Chart: { ...all.Chart, properties: chartProperties, render: (props) => ((seen = props.variant), null) } };
    const node = renderGenerativeUI({ _type: "Chart", variant, data: [{ label: "A", value: 1 }] }, library);
    // Components render through React: walk to the element and call it.
    const walk = (element) => {
      if (!element || typeof element !== "object") return;
      if (element.props?.render) return element.props.render(element.props.props);
      return [element.props?.children].flat().forEach(walk);
    };
    walk(node);
    assert.equal(seen, variant);
  });
}
