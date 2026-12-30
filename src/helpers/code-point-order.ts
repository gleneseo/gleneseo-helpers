import { Array, Order } from "effect";

/** Encodes strings as UTF-8 */
const utf8 = new TextEncoder();

/**
 * Orders strings by their Unicode code points, as Python compares strings,
 * rather than by UTF-16 code units as JavaScript's `<` and `Order.String` do.
 * The two only disagree on characters outside the Basic Multilingual Plane.
 * It compares the strings' UTF-8 bytes, whose order is the code points' order.
 */
const codePointOrder: Order.Order<string> = Order.mapInput(
  Array.makeOrder(Order.Number),
  (text: string) => Array.fromIterable(utf8.encode(text)),
);

export default codePointOrder;
