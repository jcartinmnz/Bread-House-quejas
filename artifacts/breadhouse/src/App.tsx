import { Switch, Route, Router as WouterRouter, Redirect } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/not-found";
import CustomerForm from "@/pages/CustomerForm";
import StaffDashboard from "@/pages/StaffDashboard";
import AdminAnalytics from "@/pages/AdminAnalytics";
import QRGenerator from "@/pages/QRGenerator";
import DevNav from "@/components/DevNav";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30000,
      retry: 1,
    },
  },
});

function Router() {
  return (
    <Switch>
      <Route path="/" component={() => <Redirect to="/encuesta" />} />
      <Route path="/encuesta" component={CustomerForm} />
      <Route path="/staff" component={StaffDashboard} />
      <Route path="/admin/qr" component={QRGenerator} />
      <Route path="/admin" component={AdminAnalytics} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
          <div className="flex flex-col min-h-screen">
            <DevNav />
            <div className="flex-1">
              <Router />
            </div>
          </div>
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
