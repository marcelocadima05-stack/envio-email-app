import "@/App.css";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import RioCarnaval from "./pages/RioCarnaval";
import Home from "./pages/Home";
import TheTown from "./pages/TheTown";
import TheTownPista from "./pages/TheTownPista";
import TheTownPistaPremium from "./pages/TheTownPistaPremium";
import TheTownVip from "./pages/TheTownVip";
import IngressoPage from "./pages/IngressoPage";
import Checkout from "./pages/Checkout";
import Pagamento from "./pages/Pagamento";
import Identificacao from "./pages/Identificacao";
import Dados from "./pages/Dados";
import PagamentoFinal from "./pages/PagamentoFinal";
import PagamentoCartao from "./pages/PagamentoCartao";
import Pix from "./pages/Pix";
import MeusPedidos from "./pages/MeusPedidos";
import CamaroteAllegria from "./pages/CamaroteAllegria";
import CamaroteAura from "./pages/CamaroteAura";
import CamaroteCamisa10 from "./pages/CamaroteCamisa10";
import CamaroteLoungeCarioca from "./pages/CamaroteLoungeCarioca";
import CamaroteFoliaTropical from "./pages/CamaroteFoliaTropical";
import CamaroteN1 from "./pages/CamaroteN1";
import CamarotePortela from "./pages/CamarotePortela";
import CamaroteLoungeViradouro from "./pages/CamaroteLoungeViradouro";
import CamaroteAtmosfera from "./pages/CamaroteAtmosfera";
import CamaroteRio from "./pages/CamaroteRio";
import CamaroteExplodeCoracao from "./pages/CamaroteExplodeCoracao";
import CamaroteBateriaNota10 from "./pages/CamaroteBateriaNota10";
import CamaroteNosso from "./pages/CamaroteNosso";
import ScrollToTop from "./components/ScrollToTop";
import VisitTracker from "./components/VisitTracker";
import AuthModal from "./components/AuthModal";
import CartBar from "./components/CartBar";
import { AuthProvider } from "./context/AuthContext";
import { CartProvider } from "./context/CartContext";
// Admin panel
import AdminLogin from "./pages/admin/AdminLogin";
import AdminLayout from "./pages/admin/AdminLayout";
import AdminDashboard from "./pages/admin/AdminDashboard";
import AdminOrders from "./pages/admin/AdminOrders";
import AdminEvents from "./pages/admin/AdminEvents";
import AdminUsers from "./pages/admin/AdminUsers";
import AdminSettings from "./pages/admin/AdminSettings";
import AdminReminders from "./pages/admin/AdminReminders";
import AdminProtectedRoute from "./components/AdminProtectedRoute";
import { AdminAuthProvider } from "./context/AdminAuthContext";

function App() {
  return (
    <div className="App">
      <BrowserRouter>
        <AuthProvider>
          <AdminAuthProvider>
            <CartProvider>
            <ScrollToTop />
            <VisitTracker />
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/event/rio-carnaval" element={<RioCarnaval />} />
              <Route path="/event/the-town-card" element={<TheTown />} />
              <Route path="/event/the-town-card/pista" element={<TheTownPista />} />
              <Route path="/event/the-town-card/pista-premium" element={<TheTownPistaPremium />} />
              <Route path="/event/the-town-card/vip" element={<TheTownVip />} />
              <Route path="/riocarnaval" element={<Navigate to="/event/rio-carnaval" replace />} />


              {/* Old Rio Carnaval 2027 routes — now redirect to the event page */}
              <Route path="/compre-agora" element={<Navigate to="/event/rio-carnaval" replace />} />
              <Route path="/ingressos" element={<Navigate to="/event/rio-carnaval" replace />} />
              <Route path="/ingresso/:slug" element={<IngressoPage />} />
              <Route path="/checkout" element={<Checkout />} />
              <Route path="/pagamento" element={<Pagamento />} />
              <Route path="/identificacao" element={<Identificacao />} />
              <Route path="/dados" element={<Dados />} />
              <Route path="/pagamento-final" element={<PagamentoFinal />} />
              <Route path="/pagamento-cartao" element={<PagamentoCartao />} />
              <Route path="/pix" element={<Pix />} />
              <Route path="/meus-pedidos" element={<MeusPedidos />} />
              <Route path="/camarote/allegria" element={<CamaroteAllegria />} />
              <Route path="/camarote/aura" element={<CamaroteAura />} />
              <Route path="/camarote/camisa-10" element={<CamaroteCamisa10 />} />
              <Route path="/camarote/lounge-carioca" element={<CamaroteLoungeCarioca />} />
              <Route path="/camarote/folia-tropical" element={<CamaroteFoliaTropical />} />
              <Route path="/camarote/n1" element={<CamaroteN1 />} />
              <Route path="/camarote/portela" element={<CamarotePortela />} />
              <Route path="/camarote/lounge-viradouro" element={<CamaroteLoungeViradouro />} />
              <Route path="/camarote/atmosfera" element={<CamaroteAtmosfera />} />
              <Route path="/camarote/rio" element={<CamaroteRio />} />
              <Route path="/camarote/explode-coracao" element={<CamaroteExplodeCoracao />} />
              <Route path="/camarote/bateria-nota-10" element={<CamaroteBateriaNota10 />} />
              <Route path="/camarote/nosso" element={<CamaroteNosso />} />

              {/* Admin panel */}
              <Route path="/donaspainel" element={<AdminLogin />} />
              <Route
                element={
                  <AdminProtectedRoute>
                    <AdminLayout />
                  </AdminProtectedRoute>
                }
              >
                <Route path="/donaspainel/dashboard" element={<AdminDashboard />} />
                <Route path="/donaspainel/pedidos" element={<AdminOrders />} />
                <Route path="/donaspainel/eventos" element={<AdminEvents />} />
                <Route path="/donaspainel/usuarios" element={<AdminUsers />} />
                <Route path="/donaspainel/lembretes" element={<AdminReminders />} />
                <Route path="/donaspainel/config" element={<AdminSettings />} />
              </Route>
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
            <AuthModal />
            <CartBar />
            </CartProvider>
          </AdminAuthProvider>
        </AuthProvider>
      </BrowserRouter>
    </div>
  );
}

export default App;
