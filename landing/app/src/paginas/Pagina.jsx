// Moldura das páginas internas: o mesmo menu e o mesmo rodapé da home, mais a barra de assinatura no celular.
import { Header } from "../sections/revenueos-for-subscription/App.jsx";
import Footer from "../sections/footer/App.jsx";
import { BarraAssinar } from "../vendas/Vendas.jsx";

export default function Pagina({ children }) {
  return (
    <>
      <div className="revenueos-for-subscription-root pagina-topo">
        <Header />
      </div>
      <main className="pagina-interna">{children}</main>
      <div className="footer-root">
        <Footer />
      </div>
      <BarraAssinar />
    </>
  );
}
