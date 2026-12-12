import { createRoot } from "react-dom/client";
import Checkout from "./Checkout.jsx";
import "../../global.css";
import "../../vendas/botao-metal.css";
import "../../vendas/confianca.css";
import "./checkout.css";

createRoot(document.getElementById("root")).render(<Checkout />);
