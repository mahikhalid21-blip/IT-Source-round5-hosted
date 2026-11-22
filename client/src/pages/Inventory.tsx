import { useMemo } from "react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import DeviceNetworkDiagram from "@/components/DeviceNetworkDiagram";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Textarea } from "@/components/ui/textarea";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Search, Plus, Package, AlertTriangle, Loader2, Monitor, Laptop, Server, Network, Trash2, Edit, ArrowUpCircle, ArrowDownCircle, RefreshCw, Camera, Check, ChevronsUpDown, Router, Printer } from "lucide-react";
import { useState } from "react";
import { useToast } from "@/hooks/use-toast";
import { useLocation } from "wouter";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { cn } from "@/lib/utils";

type SparePart = {
  id: string;
  partCode: string;
  name: string;
  model: string | null;
  serialNumber: string | null;
  category: string | null;
  unitCost: string;
  qtyAvailable: number;
  minStock: number;
  tenantId: string | null;
  createdAt: string;
  updatedAt: string;
};

type Device = {
  id: string;
  name: string;
  type: string;
  serialNumber: string;
  model: string;
  tenantId: string;
  assignedToUserId: string | null;
  location: string;
  status: string;
  warrantyExpiresAt: string | null;
  purchaseDate: string;
  specs: string | null;
  branchId: string | null;
};

type InventoryItem = {
  id: string;
  tenantId: string;
  name: string;
  category: string;
  brand: string | null;
  model: string | null;
  serialNumber: string | null;
  assetTag: string | null;
  status: string;
  assignedToUserId: string | null;
  notes: string | null;
  createdAt: string;
};

const DI_CATEGORIES = ["Laptop", "Desktop", "Router", "Switch", "Printer", "Other"] as const;
const DI_STATUSES = ["IN_STOCK", "ASSIGNED", "IN_REPAIR", "RETIRED"] as const;

function getDIStatusBadgeVariant(status: string) {
  switch (status) {
    case "IN_STOCK": return "default";
    case "ASSIGNED": return "secondary";
    case "IN_REPAIR": return "outline";
    case "RETIRED": return "destructive";
    default: return "default";
  }
}

function getDIStatusLabel(status: string) {
  switch (status) {
    case "IN_STOCK": return "In Stock";
    case "ASSIGNED": return "Assigned";
    case "IN_REPAIR": return "In Repair";
    case "RETIRED": return "Retired";
    default: return status;
  }
}

function getDICategoryIcon(category: string) {
  switch (category) {
    case "Laptop": return Laptop;
    case "Desktop": return Monitor;
    case "Router": return Router;
    case "Switch": return Server;
    case "Printer": return Printer;
    default: return Package;
  }
}

export default function Inventory() {
  const [searchTerm, setSearchTerm] = useState("");
  const [isAddPartOpen, setIsAddPartOpen] = useState(false);
  const [isAddDeviceOpen, setIsAddDeviceOpen] = useState(false);
  const [isEditPartOpen, setIsEditPartOpen] = useState(false);
  const [isEditDeviceOpen, setIsEditDeviceOpen] = useState(false);
  const [isAdjustStockOpen, setIsAdjustStockOpen] = useState(false);
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);
  const [selectedPart, setSelectedPart] = useState<SparePart | null>(null);
  const [selectedDevice, setSelectedDevice] = useState<Device | null>(null);
  const { toast } = useToast();
  const [location] = useLocation();
  const isAdminRoute = location.startsWith("/admin");
  const queryClient = useQueryClient();
  const currentUser = useCurrentUser();
  
  const canManageInventory = currentUser?.isSystemAdmin || 
    currentUser?.role === 'admin' || 
    currentUser?.role === 'manager';

  // Form states for spare parts
  const [newPartCode, setNewPartCode] = useState("");
  const [newPartName, setNewPartName] = useState("");
  const [newPartModel, setNewPartModel] = useState("");
  const [newPartSerial, setNewPartSerial] = useState("");
  const [newPartCategory, setNewPartCategory] = useState("");
  const [newPartUnitCost, setNewPartUnitCost] = useState("");
  const [newPartQty, setNewPartQty] = useState("");
  const [newPartMinStock, setNewPartMinStock] = useState("");

  // Form states for editing parts
  const [editPartCode, setEditPartCode] = useState("");
  const [editPartName, setEditPartName] = useState("");
  const [editPartModel, setEditPartModel] = useState("");
  const [editPartSerial, setEditPartSerial] = useState("");
  const [editPartCategory, setEditPartCategory] = useState("");
  const [editPartUnitCost, setEditPartUnitCost] = useState("");
  const [editPartMinStock, setEditPartMinStock] = useState("");

  // Form states for stock adjustment
  const [adjustType, setAdjustType] = useState<'IN' | 'OUT' | 'ADJUST'>('IN');
  const [adjustQuantity, setAdjustQuantity] = useState("");
  const [adjustReason, setAdjustReason] = useState("");

  // Form states for devices
  const [newDeviceName, setNewDeviceName] = useState("");
  const [newDeviceType, setNewDeviceType] = useState("");
  const [newDeviceSerial, setNewDeviceSerial] = useState("");
  const [newDeviceModel, setNewDeviceModel] = useState("");
  const [newDeviceLocation, setNewDeviceLocation] = useState("");
  const [newDevicePurchaseDate, setNewDevicePurchaseDate] = useState("");
  const [newDeviceWarrantyDate, setNewDeviceWarrantyDate] = useState("");
  const [newDeviceSpecs, setNewDeviceSpecs] = useState("");
  const [newDeviceBranchId, setNewDeviceBranchId] = useState("");

  // Form states for editing devices
  const [editDeviceName, setEditDeviceName] = useState("");
  const [editDeviceType, setEditDeviceType] = useState("");
  const [editDeviceSerial, setEditDeviceSerial] = useState("");
  const [editDeviceModel, setEditDeviceModel] = useState("");
  const [editDeviceLocation, setEditDeviceLocation] = useState("");
  const [editDeviceStatus, setEditDeviceStatus] = useState("");
  const [editDeviceAssignedTo, setEditDeviceAssignedTo] = useState("");
  const [editDeviceSpecs, setEditDeviceSpecs] = useState("");
  const [editDeviceBranchId, setEditDeviceBranchId] = useState("");
  const [isEmployeeComboboxOpen, setIsEmployeeComboboxOpen] = useState(false);
  const [isDeleteDeviceConfirmOpen, setIsDeleteDeviceConfirmOpen] = useState(false);

  // Devices Inventory tab state
  const [diSearchTerm, setDiSearchTerm] = useState("");
  const [diFilterStatus, setDiFilterStatus] = useState<string>("all");
  const [diFilterCategory, setDiFilterCategory] = useState<string>("all");
  const [diIsAddOpen, setDiIsAddOpen] = useState(false);
  const [diIsEditOpen, setDiIsEditOpen] = useState(false);
  const [diIsRetireConfirmOpen, setDiIsRetireConfirmOpen] = useState(false);
  const [diSelectedItem, setDiSelectedItem] = useState<InventoryItem | null>(null);
  const [diFormData, setDiFormData] = useState({
    name: "",
    category: "Laptop" as string,
    brand: "",
    model: "",
    serialNumber: "",
    assetTag: "",
    status: "IN_STOCK" as string,
    assignedToUserId: "" as string,
    notes: "",
  });

  // Fetch tenants for system admin
  const { data: tenants = [] } = useQuery({
    queryKey: ["/api/tenants"],
    queryFn: () => api.tenants.getAll(),
    enabled: currentUser?.isSystemAdmin,
  });

  const [selectedTenantId, setSelectedTenantId] = useState("");
  const tenantIdForData = currentUser?.isSystemAdmin ? (selectedTenantId || (tenants[0]?.id || "")) : (currentUser?.tenantId || "");

  // Fetch spare parts
  const { data: spareParts = [], isLoading: partsLoading } = useQuery<SparePart[]>({
    queryKey: ["/api/spare-parts"],
    queryFn: () => api.spareParts.getAll(),
  });

  // Fetch devices
  const { data: devices = [], isLoading: devicesLoading } = useQuery<Device[]>({
    queryKey: ["/api/devices", tenantIdForData],
    queryFn: () => api.devices.getAll(tenantIdForData),
    enabled: !!tenantIdForData,
  });

  // Fetch company users for assignment dropdown
  const { data: companyUsers = [] } = useQuery({
    queryKey: ["/api/users", tenantIdForData],
    queryFn: () => api.users.getAll(tenantIdForData),
    enabled: !!tenantIdForData,
  });

  // Filter to get only employees (not admins, managers, or engineers)
  const assignableEmployees = companyUsers.filter((user: any) => 
    user.role === 'employee' || user.role === 'manager' || user.role === 'admin'
  );

  // Fetch branches for the current tenant
  const { data: branches = [] } = useQuery<{ id: string; name: string }[]>({
    queryKey: ["/api/tenants", tenantIdForData, "branches"],
    queryFn: async () => {
      if (!tenantIdForData) return [];
      const res = await fetch(`/api/tenants/${tenantIdForData}/branches`, { credentials: "include" });
      if (!res.ok) return [];
      return res.json();
    },
    enabled: !!tenantIdForData,
  });

  // Devices Inventory queries and mutations
  const { data: diItems = [], isLoading: diIsLoading } = useQuery<InventoryItem[]>({
    queryKey: ["/api/inventory"],
    queryFn: () => api.devicesInventory.getAll(),
    enabled: !!currentUser,
  });

  const diAssignableUsers = companyUsers.filter((u: any) =>
    u.role === 'employee' || u.role === 'manager' || u.role === 'admin'
  );

  const diCreateMutation = useMutation({
    mutationFn: (data: any) => api.devicesInventory.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/inventory"] });
      toast({ title: "Device added", description: "Inventory item created successfully." });
      setDiIsAddOpen(false);
      diResetForm();
    },
    onError: (err: Error) => {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    },
  });

  const diUpdateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: any }) => api.devicesInventory.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/inventory"] });
      toast({ title: "Device updated", description: "Inventory item updated successfully." });
      setDiIsEditOpen(false);
      setDiSelectedItem(null);
      diResetForm();
    },
    onError: (err: Error) => {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    },
  });

  const diRetireMutation = useMutation({
    mutationFn: (id: string) => api.devicesInventory.update(id, { status: "RETIRED" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/inventory"] });
      toast({ title: "Device retired", description: "Device has been marked as retired." });
      setDiIsRetireConfirmOpen(false);
      setDiSelectedItem(null);
    },
    onError: (err: Error) => {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    },
  });

  function diResetForm() {
    setDiFormData({
      name: "", category: "Laptop", brand: "", model: "",
      serialNumber: "", assetTag: "", status: "IN_STOCK",
      assignedToUserId: "", notes: "",
    });
  }

  function diOpenEdit(item: InventoryItem) {
    setDiSelectedItem(item);
    setDiFormData({
      name: item.name,
      category: item.category,
      brand: item.brand || "",
      model: item.model || "",
      serialNumber: item.serialNumber || "",
      assetTag: item.assetTag || "",
      status: item.status,
      assignedToUserId: item.assignedToUserId || "",
      notes: item.notes || "",
    });
    setDiIsEditOpen(true);
  }

  function diHandleSubmitAdd() {
    const payload: any = {
      name: diFormData.name,
      category: diFormData.category,
      status: diFormData.status,
    };
    if (diFormData.brand) payload.brand = diFormData.brand;
    if (diFormData.model) payload.model = diFormData.model;
    if (diFormData.serialNumber) payload.serialNumber = diFormData.serialNumber;
    if (diFormData.assetTag) payload.assetTag = diFormData.assetTag;
    if (diFormData.notes) payload.notes = diFormData.notes;
    if (diFormData.assignedToUserId) payload.assignedToUserId = diFormData.assignedToUserId;
    diCreateMutation.mutate(payload);
  }

  function diHandleSubmitEdit() {
    if (!diSelectedItem) return;
    const payload: any = {
      name: diFormData.name,
      category: diFormData.category,
      status: diFormData.status,
      brand: diFormData.brand || null,
      model: diFormData.model || null,
      serialNumber: diFormData.serialNumber || null,
      assetTag: diFormData.assetTag || null,
      notes: diFormData.notes || null,
      assignedToUserId: diFormData.assignedToUserId || null,
    };
    diUpdateMutation.mutate({ id: diSelectedItem.id, data: payload });
  }

  const diGetUserName = (userId: string | null) => {
    if (!userId) return null;
    const user = companyUsers.find((u: any) => u.id === userId);
    return user?.name || "Unknown";
  };

  const diFilteredItems = diItems.filter((item) => {
    const matchesSearch = !diSearchTerm ||
      item.name.toLowerCase().includes(diSearchTerm.toLowerCase()) ||
      (item.brand && item.brand.toLowerCase().includes(diSearchTerm.toLowerCase())) ||
      (item.model && item.model.toLowerCase().includes(diSearchTerm.toLowerCase())) ||
      (item.serialNumber && item.serialNumber.toLowerCase().includes(diSearchTerm.toLowerCase())) ||
      (item.assetTag && item.assetTag.toLowerCase().includes(diSearchTerm.toLowerCase()));
    const matchesStatus = diFilterStatus === "all" || item.status === diFilterStatus;
    const matchesCategory = diFilterCategory === "all" || item.category === diFilterCategory;
    return matchesSearch && matchesStatus && matchesCategory;
  });

  const diStatusCounts = {
    total: diItems.length,
    inStock: diItems.filter(i => i.status === "IN_STOCK").length,
    assigned: diItems.filter(i => i.status === "ASSIGNED").length,
    inRepair: diItems.filter(i => i.status === "IN_REPAIR").length,
    retired: diItems.filter(i => i.status === "RETIRED").length,
  };

  // Create part mutation
  const createPartMutation = useMutation({
    mutationFn: (data: any) => api.spareParts.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/spare-parts"] });
      setIsAddPartOpen(false);
      resetPartForm();
      toast({ title: "Part Added", description: "Inventory updated successfully." });
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message || "Failed to add part", variant: "destructive" });
    },
  });

  // Update part mutation
  const updatePartMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: any }) => api.spareParts.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/spare-parts"] });
      setIsEditPartOpen(false);
      setSelectedPart(null);
      toast({ title: "Part Updated", description: "Inventory updated successfully." });
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message || "Failed to update part", variant: "destructive" });
    },
  });

  // Delete part mutation
  const deletePartMutation = useMutation({
    mutationFn: (id: string) => api.spareParts.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/spare-parts"] });
      setIsDeleteConfirmOpen(false);
      setSelectedPart(null);
      toast({ title: "Part Deleted", description: "Item removed from inventory." });
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message || "Failed to delete part", variant: "destructive" });
    },
  });

  // Adjust stock mutation
  const adjustStockMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: { type: 'IN' | 'OUT' | 'ADJUST', quantity: number, reason: string } }) => 
      api.spareParts.adjustStock(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/spare-parts"] });
      setIsAdjustStockOpen(false);
      setSelectedPart(null);
      resetAdjustForm();
      toast({ title: "Stock Adjusted", description: "Inventory levels updated." });
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message || "Failed to adjust stock", variant: "destructive" });
    },
  });

  // Create device mutation
  const createDeviceMutation = useMutation({
    mutationFn: (data: any) => api.devices.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/devices"] });
      setIsAddDeviceOpen(false);
      resetDeviceForm();
      toast({ title: "Asset Added", description: "New device has been registered." });
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message || "Failed to add device", variant: "destructive" });
    },
  });

  // Update device mutation
  const updateDeviceMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: any }) => api.devices.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/devices"] });
      setIsEditDeviceOpen(false);
      setSelectedDevice(null);
      toast({ title: "Device Updated", description: "Device information has been updated." });
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message || "Failed to update device", variant: "destructive" });
    },
  });

  // Delete device mutation
  const deleteDeviceMutation = useMutation({
    mutationFn: (id: string) => api.devices.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/devices"] });
      setIsDeleteDeviceConfirmOpen(false);
      setSelectedDevice(null);
      toast({ title: "Device Deleted", description: "Device has been removed from inventory." });
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message || "Failed to delete device", variant: "destructive" });
    },
  });

  const resetPartForm = () => {
    setNewPartCode("");
    setNewPartName("");
    setNewPartModel("");
    setNewPartSerial("");
    setNewPartCategory("");
    setNewPartUnitCost("");
    setNewPartQty("");
    setNewPartMinStock("");
  };

  const resetAdjustForm = () => {
    setAdjustType('IN');
    setAdjustQuantity("");
    setAdjustReason("");
  };

  const resetDeviceForm = () => {
    setNewDeviceName("");
    setNewDeviceType("");
    setNewDeviceSerial("");
    setNewDeviceModel("");
    setNewDeviceLocation("");
    setNewDevicePurchaseDate("");
    setNewDeviceWarrantyDate("");
    setNewDeviceSpecs("");
    setNewDeviceBranchId("");
  };

  const handleAddPart = (e: React.FormEvent) => {
    e.preventDefault();
    createPartMutation.mutate({
      partCode: newPartCode,
      name: newPartName,
      model: newPartModel || null,
      serialNumber: newPartSerial || null,
      category: newPartCategory || null,
      unitCost: newPartUnitCost || "0",
      qtyAvailable: parseInt(newPartQty) || 0,
      minStock: parseInt(newPartMinStock) || 0,
      tenantId: tenantIdForData || null,
    });
  };

  const handleOpenEditPart = (part: SparePart) => {
    setSelectedPart(part);
    setEditPartCode(part.partCode);
    setEditPartName(part.name);
    setEditPartModel(part.model || "");
    setEditPartSerial(part.serialNumber || "");
    setEditPartCategory(part.category || "");
    setEditPartUnitCost(part.unitCost || "0");
    setEditPartMinStock(part.minStock?.toString() || "0");
    setIsEditPartOpen(true);
  };

  const handleUpdatePart = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPart) return;
    updatePartMutation.mutate({
      id: selectedPart.id,
      data: {
        partCode: editPartCode,
        name: editPartName,
        model: editPartModel || null,
        serialNumber: editPartSerial || null,
        category: editPartCategory || null,
        unitCost: editPartUnitCost || "0",
        minStock: parseInt(editPartMinStock) || 0,
      },
    });
  };

  const handleOpenAdjustStock = (part: SparePart) => {
    setSelectedPart(part);
    resetAdjustForm();
    setIsAdjustStockOpen(true);
  };

  const handleAdjustStock = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPart) return;
    adjustStockMutation.mutate({
      id: selectedPart.id,
      data: {
        type: adjustType,
        quantity: parseInt(adjustQuantity),
        reason: adjustReason,
      },
    });
  };

  const handleOpenDeleteConfirm = (part: SparePart) => {
    setSelectedPart(part);
    setIsDeleteConfirmOpen(true);
  };

  const handleConfirmDelete = () => {
    if (!selectedPart) return;
    deletePartMutation.mutate(selectedPart.id);
  };

  const handleAddDevice = (e: React.FormEvent) => {
    e.preventDefault();
    createDeviceMutation.mutate({
      name: newDeviceName,
      type: newDeviceType,
      serialNumber: newDeviceSerial,
      model: newDeviceModel,
      tenantId: tenantIdForData,
      location: newDeviceLocation,
      status: "active",
      purchaseDate: new Date(newDevicePurchaseDate).toISOString(),
      warrantyExpiresAt: newDeviceWarrantyDate ? new Date(newDeviceWarrantyDate).toISOString() : null,
      specs: newDeviceSpecs || null,
      branchId: newDeviceBranchId || null,
    });
  };

  const handleOpenEditDevice = (device: Device) => {
    setSelectedDevice(device);
    setEditDeviceName(device.name);
    setEditDeviceType(device.type);
    setEditDeviceSerial(device.serialNumber || "");
    setEditDeviceModel(device.model || "");
    setEditDeviceLocation(device.location || "");
    setEditDeviceStatus(device.status);
    setEditDeviceAssignedTo(device.assignedToUserId || "");
    setEditDeviceSpecs(device.specs || "");
    setEditDeviceBranchId(device.branchId || "");
    setIsEditDeviceOpen(true);
  };

  const handleOpenDeleteDeviceConfirm = (device: Device) => {
    setSelectedDevice(device);
    setIsDeleteDeviceConfirmOpen(true);
  };

  const handleConfirmDeleteDevice = () => {
    if (!selectedDevice) return;
    deleteDeviceMutation.mutate(selectedDevice.id);
  };

  const handleUpdateDevice = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDevice) return;
    updateDeviceMutation.mutate({
      id: selectedDevice.id,
      data: {
        name: editDeviceName,
        type: editDeviceType,
        serialNumber: editDeviceSerial,
        model: editDeviceModel,
        location: editDeviceLocation,
        status: editDeviceStatus,
        assignedToUserId: editDeviceAssignedTo || null,
        specs: editDeviceSpecs || null,
        branchId: editDeviceBranchId || null,
      },
    });
  };

  const getAssignedUserName = (userId: string | null) => {
    if (!userId) return null;
    const user = companyUsers.find((u: any) => u.id === userId);
    return user ? user.fullName || user.username : null;
  };

  const getDeviceIcon = (type: string) => {
    switch (type) {
      case "laptop": return <Laptop size={16} />;
      case "desktop": return <Monitor size={16} />;
      case "server": return <Server size={16} />;
      case "network": return <Network size={16} />;
      case "cctv": return <Camera size={16} />;
      default: return <Monitor size={16} />;
    }
  };

  const getWarrantyStatus = (dateString: string | null) => {
    if (!dateString) return <Badge variant="outline">No Warranty</Badge>;
    const today = new Date();
    const expiry = new Date(dateString);
    const monthsLeft = (expiry.getTime() - today.getTime()) / (1000 * 60 * 60 * 24 * 30);
    if (monthsLeft < 0) return <Badge variant="destructive">Expired</Badge>;
    if (monthsLeft < 3) return <Badge className="bg-amber-100 text-amber-800 border-amber-200">Expiring Soon</Badge>;
    return <Badge variant="outline" className="bg-green-50 text-green-700 border-green-200">Active Warranty</Badge>;
  };

  const getStockStatus = (part: SparePart) => {
    if (part.qtyAvailable <= 0) return <Badge variant="destructive">Out of Stock</Badge>;
    if (part.qtyAvailable <= part.minStock) return <Badge className="bg-amber-100 text-amber-800 border-amber-200">Low Stock</Badge>;
    return <Badge variant="outline" className="bg-green-50 text-green-700 border-green-200">In Stock</Badge>;
  };

  const filteredParts = spareParts.filter(part =>
    part.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    part.partCode.toLowerCase().includes(searchTerm.toLowerCase()) ||
    (part.serialNumber || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
    (part.model || "").toLowerCase().includes(searchTerm.toLowerCase())
  );

  const filteredDevices = devices.filter(device =>
    device.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    device.serialNumber.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const lowStockParts = spareParts.filter(part => part.qtyAvailable <= part.minStock);

  const deviceTypeCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    devices.forEach(device => {
      const type = device.type || "other";
      counts[type] = (counts[type] || 0) + 1;
    });
    return Object.entries(counts).map(([type, count]) => ({ type, count }));
  }, [devices]);

  return (
    <DashboardLayout isAdmin={isAdminRoute}>
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-3xl font-heading font-bold text-foreground">Inventory</h1>
          <p className="text-muted-foreground mt-1">Manage assets and spare parts in one place.</p>
        </div>

        {currentUser?.isSystemAdmin && tenants.length > 0 && (
          <Select value={selectedTenantId || tenants[0]?.id} onValueChange={setSelectedTenantId}>
            <SelectTrigger className="w-[200px]" data-testid="select-tenant-filter">
              <SelectValue placeholder="Select company" />
            </SelectTrigger>
            <SelectContent>
              {tenants.map((tenant: any) => (
                <SelectItem key={tenant.id} value={tenant.id}>{tenant.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-lg">Total Assets</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{devices.length}</div>
            <p className="text-muted-foreground text-sm mt-1">Devices tracked</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-lg">Spare Parts</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{spareParts.length}</div>
            <p className="text-muted-foreground text-sm mt-1">Items in inventory</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-lg">Total Stock Value</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">
              {spareParts.reduce((sum, p) => sum + (parseFloat(p.unitCost || "0") * p.qtyAvailable), 0).toFixed(2)}
            </div>
            <p className="text-muted-foreground text-sm mt-1">Inventory value</p>
          </CardContent>
        </Card>
        <Card className={lowStockParts.length > 0 ? "border-amber-200 bg-amber-50/50" : ""}>
          <CardHeader className="pb-2">
            <CardTitle className="text-lg flex items-center gap-2">
              {lowStockParts.length > 0 && <AlertTriangle className="h-4 w-4 text-amber-600" />}
              Low Stock Items
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{lowStockParts.length}</div>
            <p className="text-muted-foreground text-sm mt-1">Need restocking</p>
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="parts" className="w-full">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
          <TabsList>
            <TabsTrigger value="parts" data-testid="tab-spare-parts">Spare Parts</TabsTrigger>
            <TabsTrigger value="assets" data-testid="tab-assets">Assets</TabsTrigger>
            <TabsTrigger value="devices-inventory" data-testid="tab-devices-inventory">Devices Inventory</TabsTrigger>
          </TabsList>

          <div className="flex items-center gap-4">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search inventory..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-9 w-[250px]"
                data-testid="input-search"
              />
            </div>
            
            {canManageInventory && (
              <>
                <Dialog open={isAddDeviceOpen} onOpenChange={setIsAddDeviceOpen}>
                  <DialogTrigger asChild>
                    <Button variant="outline" className="gap-2" data-testid="button-add-device">
                      <Plus size={16} /> Add Asset
                    </Button>
                  </DialogTrigger>
                  <DialogContent className="max-h-[85vh] overflow-y-auto">
                    <DialogHeader>
                      <DialogTitle>Add New Asset</DialogTitle>
                      <DialogDescription>Register a new device in the inventory.</DialogDescription>
                    </DialogHeader>
                    <form onSubmit={handleAddDevice} className="space-y-4 py-4">
                      <div className="grid gap-2">
                        <Label htmlFor="device-name">Device Name</Label>
                        <Input id="device-name" data-testid="input-device-name" placeholder="e.g. Dell Laptop" value={newDeviceName} onChange={(e) => setNewDeviceName(e.target.value)} required />
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label htmlFor="device-model">Model</Label>
                          <Input id="device-model" data-testid="input-device-model" placeholder="e.g. Latitude 5520" value={newDeviceModel} onChange={(e) => setNewDeviceModel(e.target.value)} required />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="device-type">Type</Label>
                          <Select value={newDeviceType} onValueChange={setNewDeviceType}>
                            <SelectTrigger data-testid="select-device-type"><SelectValue placeholder="Select type" /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="laptop">Laptop</SelectItem>
                              <SelectItem value="desktop">Desktop</SelectItem>
                              <SelectItem value="server">Server</SelectItem>
                              <SelectItem value="network">Network</SelectItem>
                              <SelectItem value="peripheral">Peripheral</SelectItem>
                              <SelectItem value="printer">Printer</SelectItem>
                              <SelectItem value="cctv">CCTV</SelectItem>
                              <SelectItem value="other">Other</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="device-serial">Serial Number</Label>
                          <Input id="device-serial" data-testid="input-serial-number" value={newDeviceSerial} onChange={(e) => setNewDeviceSerial(e.target.value)} required />
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label htmlFor="device-location">Location</Label>
                          <Input id="device-location" data-testid="input-device-location" placeholder="e.g. Office Floor 3" value={newDeviceLocation} onChange={(e) => setNewDeviceLocation(e.target.value)} required />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="device-branch">Branch</Label>
                          <Select value={newDeviceBranchId || "no-branch"} onValueChange={(val) => setNewDeviceBranchId(val === "no-branch" ? "" : val)}>
                            <SelectTrigger data-testid="select-device-branch"><SelectValue placeholder="Select branch" /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="no-branch">No Branch</SelectItem>
                              {branches.map((branch) => (
                                <SelectItem key={branch.id} value={branch.id}>{branch.name}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="device-specs">Specifications</Label>
                        <Textarea id="device-specs" data-testid="input-device-specs" placeholder="e.g. Intel i7, 16GB RAM, 512GB SSD" value={newDeviceSpecs} onChange={(e) => setNewDeviceSpecs(e.target.value)} rows={2} />
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label htmlFor="device-purchase">Purchase Date</Label>
                          <Input id="device-purchase" data-testid="input-purchase-date" type="date" value={newDevicePurchaseDate} onChange={(e) => setNewDevicePurchaseDate(e.target.value)} required />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="device-warranty">Warranty Expires</Label>
                          <Input id="device-warranty" data-testid="input-warranty-date" type="date" value={newDeviceWarrantyDate} onChange={(e) => setNewDeviceWarrantyDate(e.target.value)} />
                        </div>
                      </div>
                      <DialogFooter>
                        <Button type="submit" disabled={createDeviceMutation.isPending} data-testid="button-submit-device">
                          {createDeviceMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                          Register Asset
                        </Button>
                      </DialogFooter>
                    </form>
                  </DialogContent>
                </Dialog>

                <Dialog open={isAddPartOpen} onOpenChange={setIsAddPartOpen}>
                  <DialogTrigger asChild>
                    <Button className="gap-2" data-testid="button-add-part">
                      <Plus size={16} /> Add Part
                    </Button>
                  </DialogTrigger>
                  <DialogContent className="max-w-lg">
                    <DialogHeader>
                      <DialogTitle>Add New Spare Part</DialogTitle>
                      <DialogDescription>Add a new item to the spare parts inventory.</DialogDescription>
                    </DialogHeader>
                    <form onSubmit={handleAddPart} className="space-y-4 py-4">
                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label htmlFor="part-code">Part Code *</Label>
                          <Input id="part-code" data-testid="input-part-code" placeholder="e.g. RAM-DDR4-16GB" value={newPartCode} onChange={(e) => setNewPartCode(e.target.value)} required />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="part-name">Name *</Label>
                          <Input id="part-name" data-testid="input-part-name" placeholder="e.g. DDR4 RAM 16GB" value={newPartName} onChange={(e) => setNewPartName(e.target.value)} required />
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label htmlFor="part-model">Model</Label>
                          <Input id="part-model" data-testid="input-model" placeholder="e.g. Kingston Fury" value={newPartModel} onChange={(e) => setNewPartModel(e.target.value)} />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="part-serial">Serial Number</Label>
                          <Input id="part-serial" data-testid="input-serial" placeholder="Optional" value={newPartSerial} onChange={(e) => setNewPartSerial(e.target.value)} />
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label htmlFor="part-category">Category</Label>
                          <Select value={newPartCategory} onValueChange={setNewPartCategory}>
                            <SelectTrigger data-testid="select-category"><SelectValue placeholder="Select category" /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="laptop">Laptop</SelectItem>
                              <SelectItem value="pc">PC</SelectItem>
                              <SelectItem value="network">Network</SelectItem>
                              <SelectItem value="printer">Printer</SelectItem>
                              <SelectItem value="cable">Cable</SelectItem>
                              <SelectItem value="accessory">Accessory</SelectItem>
                              <SelectItem value="other">Other</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="part-cost">Unit Cost</Label>
                          <Input id="part-cost" data-testid="input-unit-cost" type="number" step="0.01" placeholder="0.00" value={newPartUnitCost} onChange={(e) => setNewPartUnitCost(e.target.value)} />
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label htmlFor="part-qty">Initial Quantity *</Label>
                          <Input id="part-qty" data-testid="input-quantity" type="number" min="0" value={newPartQty} onChange={(e) => setNewPartQty(e.target.value)} required />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="part-minstock">Min Stock Level</Label>
                          <Input id="part-minstock" data-testid="input-min-stock" type="number" min="0" placeholder="0" value={newPartMinStock} onChange={(e) => setNewPartMinStock(e.target.value)} />
                        </div>
                      </div>
                      <DialogFooter>
                        <Button type="submit" disabled={createPartMutation.isPending} data-testid="button-submit-part">
                          {createPartMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                          Add to Inventory
                        </Button>
                      </DialogFooter>
                    </form>
                  </DialogContent>
                </Dialog>
              </>
            )}
          </div>
        </div>

        <TabsContent value="assets">
          {/* Device Network Diagram */}
          {devices.length > 0 && (
            <Card className="mb-6">
              <CardHeader className="pb-2">
                <CardTitle className="text-lg">Device Network Overview</CardTitle>
              </CardHeader>
              <CardContent className="flex justify-center py-4">
                <DeviceNetworkDiagram devices={deviceTypeCounts} size="lg" />
              </CardContent>
            </Card>
          )}

          <Card>
            <CardContent className="pt-6">
              {devicesLoading ? (
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Device</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Serial Number</TableHead>
                      <TableHead>Assigned To</TableHead>
                      <TableHead>Location</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Warranty</TableHead>
                      {canManageInventory && <TableHead className="text-right">Actions</TableHead>}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredDevices.map((device) => (
                      <TableRow key={device.id} data-testid={`row-device-${device.id}`}>
                        <TableCell>
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center text-primary">
                              {getDeviceIcon(device.type)}
                            </div>
                            <div>
                              <p className="font-medium">{device.name}</p>
                              <p className="text-xs text-muted-foreground">{device.model}</p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="capitalize">{device.type}</TableCell>
                        <TableCell className="font-mono text-xs">{device.serialNumber}</TableCell>
                        <TableCell>
                          {device.assignedToUserId ? (
                            <span className="text-sm">{getAssignedUserName(device.assignedToUserId)}</span>
                          ) : (
                            <span className="text-sm text-muted-foreground">Unassigned</span>
                          )}
                        </TableCell>
                        <TableCell>{device.location}</TableCell>
                        <TableCell>
                          <Badge variant={device.status === "active" ? "default" : "secondary"} className="capitalize">{device.status}</Badge>
                        </TableCell>
                        <TableCell>{getWarrantyStatus(device.warrantyExpiresAt)}</TableCell>
                        {canManageInventory && (
                          <TableCell className="text-right">
                            <div className="flex items-center justify-end gap-1">
                              <Button variant="ghost" size="icon" onClick={() => handleOpenEditDevice(device)} title="Edit Device" data-testid={`button-edit-device-${device.id}`}>
                                <Edit size={16} />
                              </Button>
                              <Button variant="ghost" size="icon" onClick={() => handleOpenDeleteDeviceConfirm(device)} title="Delete Device" className="text-destructive hover:text-destructive" data-testid={`button-delete-device-${device.id}`}>
                                <Trash2 size={16} />
                              </Button>
                            </div>
                          </TableCell>
                        )}
                      </TableRow>
                    ))}
                    {filteredDevices.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={canManageInventory ? 8 : 7} className="text-center py-8 text-muted-foreground">No devices found</TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="parts">
          <Card>
            <CardContent className="pt-6">
              {partsLoading ? (
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Part Code</TableHead>
                      <TableHead>Name</TableHead>
                      <TableHead>Category</TableHead>
                      <TableHead>Unit Cost</TableHead>
                      <TableHead>Qty Available</TableHead>
                      <TableHead>Status</TableHead>
                      {canManageInventory && <TableHead className="text-right">Actions</TableHead>}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredParts.map((part) => (
                      <TableRow key={part.id} data-testid={`row-part-${part.id}`}>
                        <TableCell className="font-mono text-sm">{part.partCode}</TableCell>
                        <TableCell>
                          <div>
                            <p className="font-medium">{part.name}</p>
                            {part.model && <p className="text-xs text-muted-foreground">{part.model}</p>}
                          </div>
                        </TableCell>
                        <TableCell>
                          {part.category && <Badge variant="secondary" className="capitalize">{part.category}</Badge>}
                        </TableCell>
                        <TableCell>{parseFloat(part.unitCost || "0").toFixed(2)}</TableCell>
                        <TableCell>
                          <span className={part.qtyAvailable <= part.minStock ? "text-amber-600 font-medium" : ""}>
                            {part.qtyAvailable}
                          </span>
                          {part.minStock > 0 && (
                            <span className="text-xs text-muted-foreground ml-1">(min: {part.minStock})</span>
                          )}
                        </TableCell>
                        <TableCell>{getStockStatus(part)}</TableCell>
                        {canManageInventory && (
                          <TableCell className="text-right">
                            <div className="flex items-center justify-end gap-1">
                              <Button variant="ghost" size="icon" onClick={() => handleOpenAdjustStock(part)} title="Adjust Stock" data-testid={`button-adjust-${part.id}`}>
                                <RefreshCw size={16} />
                              </Button>
                              <Button variant="ghost" size="icon" onClick={() => handleOpenEditPart(part)} title="Edit" data-testid={`button-edit-part-${part.id}`}>
                                <Edit size={16} />
                              </Button>
                              <Button variant="ghost" size="icon" onClick={() => handleOpenDeleteConfirm(part)} title="Delete" className="text-destructive hover:text-destructive" data-testid={`button-delete-part-${part.id}`}>
                                <Trash2 size={16} />
                              </Button>
                            </div>
                          </TableCell>
                        )}
                      </TableRow>
                    ))}
                    {filteredParts.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={canManageInventory ? 7 : 6} className="text-center py-8 text-muted-foreground">No spare parts found</TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="devices-inventory">
          <div className="space-y-6">
            <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
              <Card>
                <CardContent className="p-4 text-center">
                  <div className="text-2xl font-bold" data-testid="text-di-total-devices">{diStatusCounts.total}</div>
                  <div className="text-sm text-muted-foreground">Total Devices</div>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4 text-center">
                  <div className="text-2xl font-bold text-green-600" data-testid="text-di-in-stock">{diStatusCounts.inStock}</div>
                  <div className="text-sm text-muted-foreground">In Stock</div>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4 text-center">
                  <div className="text-2xl font-bold text-blue-600" data-testid="text-di-assigned">{diStatusCounts.assigned}</div>
                  <div className="text-sm text-muted-foreground">Assigned</div>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4 text-center">
                  <div className="text-2xl font-bold text-orange-600" data-testid="text-di-in-repair">{diStatusCounts.inRepair}</div>
                  <div className="text-sm text-muted-foreground">In Repair</div>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4 text-center">
                  <div className="text-2xl font-bold text-gray-400" data-testid="text-di-retired">{diStatusCounts.retired}</div>
                  <div className="text-sm text-muted-foreground">Retired</div>
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardHeader>
                <div className="flex flex-col sm:flex-row justify-between gap-4">
                  <CardTitle className="flex items-center gap-2">
                    <Package className="h-5 w-5" />
                    Devices Inventory
                  </CardTitle>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                      <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                      <Input
                        placeholder="Search devices..."
                        value={diSearchTerm}
                        onChange={(e) => setDiSearchTerm(e.target.value)}
                        className="pl-9 w-48"
                        data-testid="input-di-search"
                      />
                    </div>
                    <Select value={diFilterStatus} onValueChange={setDiFilterStatus}>
                      <SelectTrigger className="w-32" data-testid="select-di-filter-status">
                        <SelectValue placeholder="Status" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Status</SelectItem>
                        {DI_STATUSES.map(s => (
                          <SelectItem key={s} value={s}>{getDIStatusLabel(s)}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Select value={diFilterCategory} onValueChange={setDiFilterCategory}>
                      <SelectTrigger className="w-32" data-testid="select-di-filter-category">
                        <SelectValue placeholder="Category" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Categories</SelectItem>
                        {DI_CATEGORIES.map(c => (
                          <SelectItem key={c} value={c}>{c}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {canManageInventory && (
                      <Button onClick={() => { diResetForm(); setDiIsAddOpen(true); }} data-testid="button-di-add-device">
                        <Plus className="h-4 w-4 mr-1" /> Add Device
                      </Button>
                    )}
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                {diIsLoading ? (
                  <div className="flex items-center justify-center py-12">
                    <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                  </div>
                ) : diFilteredItems.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
                    <Package className="h-12 w-12 mb-2" />
                    <p data-testid="text-di-empty-state">{diItems.length === 0 ? "No devices in inventory yet" : "No devices match your filters"}</p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Name</TableHead>
                          <TableHead>Category</TableHead>
                          <TableHead>Brand / Model</TableHead>
                          <TableHead>Serial / Asset Tag</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead>Assigned To</TableHead>
                          {canManageInventory && <TableHead className="w-16">Actions</TableHead>}
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {diFilteredItems.map((item) => {
                          const Icon = getDICategoryIcon(item.category);
                          return (
                            <TableRow key={item.id} data-testid={`row-di-device-${item.id}`}>
                              <TableCell className="font-medium">
                                <div className="flex items-center gap-2">
                                  <Icon className="h-4 w-4 text-muted-foreground" />
                                  {item.name}
                                </div>
                              </TableCell>
                              <TableCell>{item.category}</TableCell>
                              <TableCell>
                                <div>
                                  {item.brand && <span className="text-sm">{item.brand}</span>}
                                  {item.brand && item.model && <span className="text-muted-foreground"> / </span>}
                                  {item.model && <span className="text-sm text-muted-foreground">{item.model}</span>}
                                  {!item.brand && !item.model && <span className="text-muted-foreground">—</span>}
                                </div>
                              </TableCell>
                              <TableCell>
                                <div className="text-sm">
                                  {item.serialNumber && <div>SN: {item.serialNumber}</div>}
                                  {item.assetTag && <div className="text-muted-foreground">Tag: {item.assetTag}</div>}
                                  {!item.serialNumber && !item.assetTag && <span className="text-muted-foreground">—</span>}
                                </div>
                              </TableCell>
                              <TableCell>
                                <Badge variant={getDIStatusBadgeVariant(item.status) as any} data-testid={`badge-di-status-${item.id}`}>
                                  {getDIStatusLabel(item.status)}
                                </Badge>
                              </TableCell>
                              <TableCell>
                                {item.assignedToUserId ? (
                                  <span data-testid={`text-di-assigned-${item.id}`}>{diGetUserName(item.assignedToUserId)}</span>
                                ) : (
                                  <Badge variant="outline" data-testid={`badge-di-unassigned-${item.id}`}>Unassigned</Badge>
                                )}
                              </TableCell>
                              {canManageInventory && (
                                <TableCell>
                                  <div className="flex gap-1">
                                    <Button variant="ghost" size="icon" onClick={() => diOpenEdit(item)} data-testid={`button-di-edit-${item.id}`}>
                                      <Edit className="h-4 w-4" />
                                    </Button>
                                    <Button variant="ghost" size="icon" onClick={() => { setDiSelectedItem(item); setDiIsRetireConfirmOpen(true); }} data-testid={`button-di-retire-${item.id}`}>
                                      <Trash2 className="h-4 w-4 text-destructive" />
                                    </Button>
                                  </div>
                                </TableCell>
                              )}
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          <Dialog open={diIsAddOpen} onOpenChange={setDiIsAddOpen}>
            <DialogContent className="max-w-lg">
              <DialogHeader>
                <DialogTitle>Add New Device</DialogTitle>
              </DialogHeader>
              <div className="grid gap-4 py-2">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="di-name">Name *</Label>
                    <Input id="di-name" value={diFormData.name} onChange={(e) => setDiFormData(f => ({ ...f, name: e.target.value }))} placeholder="e.g. Dell Latitude 5520" data-testid="input-di-device-name" />
                  </div>
                  <div>
                    <Label htmlFor="di-category">Category *</Label>
                    <Select value={diFormData.category} onValueChange={(v) => setDiFormData(f => ({ ...f, category: v }))}>
                      <SelectTrigger data-testid="select-di-device-category"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {DI_CATEGORIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="di-brand">Brand</Label>
                    <Input id="di-brand" value={diFormData.brand} onChange={(e) => setDiFormData(f => ({ ...f, brand: e.target.value }))} placeholder="e.g. Dell" data-testid="input-di-device-brand" />
                  </div>
                  <div>
                    <Label htmlFor="di-model">Model</Label>
                    <Input id="di-model" value={diFormData.model} onChange={(e) => setDiFormData(f => ({ ...f, model: e.target.value }))} placeholder="e.g. Latitude 5520" data-testid="input-di-device-model" />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="di-serial">Serial Number</Label>
                    <Input id="di-serial" value={diFormData.serialNumber} onChange={(e) => setDiFormData(f => ({ ...f, serialNumber: e.target.value }))} data-testid="input-di-device-serial" />
                  </div>
                  <div>
                    <Label htmlFor="di-asset-tag">Asset Tag</Label>
                    <Input id="di-asset-tag" value={diFormData.assetTag} onChange={(e) => setDiFormData(f => ({ ...f, assetTag: e.target.value }))} data-testid="input-di-device-asset-tag" />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="di-status">Status</Label>
                    <Select value={diFormData.status} onValueChange={(v) => setDiFormData(f => ({ ...f, status: v }))}>
                      <SelectTrigger data-testid="select-di-device-status"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {DI_STATUSES.map(s => <SelectItem key={s} value={s}>{getDIStatusLabel(s)}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label htmlFor="di-assign">Assign To Employee</Label>
                    <Select value={diFormData.assignedToUserId} onValueChange={(v) => setDiFormData(f => ({ ...f, assignedToUserId: v === "none" ? "" : v }))}>
                      <SelectTrigger data-testid="select-di-device-assign"><SelectValue placeholder="Unassigned" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Unassigned</SelectItem>
                        {diAssignableUsers.map((u: any) => (
                          <SelectItem key={u.id} value={u.id}>{u.name} ({u.role})</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div>
                  <Label htmlFor="di-notes">Notes</Label>
                  <Textarea id="di-notes" value={diFormData.notes} onChange={(e) => setDiFormData(f => ({ ...f, notes: e.target.value }))} rows={2} data-testid="input-di-device-notes" />
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setDiIsAddOpen(false)} data-testid="button-di-cancel-add">Cancel</Button>
                <Button onClick={diHandleSubmitAdd} disabled={!diFormData.name || diCreateMutation.isPending} data-testid="button-di-submit-add">
                  {diCreateMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : null}
                  Add Device
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          <Dialog open={diIsEditOpen} onOpenChange={setDiIsEditOpen}>
            <DialogContent className="max-w-lg">
              <DialogHeader>
                <DialogTitle>Edit Device</DialogTitle>
              </DialogHeader>
              <div className="grid gap-4 py-2">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="di-edit-name">Name *</Label>
                    <Input id="di-edit-name" value={diFormData.name} onChange={(e) => setDiFormData(f => ({ ...f, name: e.target.value }))} data-testid="input-di-edit-device-name" />
                  </div>
                  <div>
                    <Label htmlFor="di-edit-category">Category *</Label>
                    <Select value={diFormData.category} onValueChange={(v) => setDiFormData(f => ({ ...f, category: v }))}>
                      <SelectTrigger data-testid="select-di-edit-device-category"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {DI_CATEGORIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="di-edit-brand">Brand</Label>
                    <Input id="di-edit-brand" value={diFormData.brand} onChange={(e) => setDiFormData(f => ({ ...f, brand: e.target.value }))} data-testid="input-di-edit-device-brand" />
                  </div>
                  <div>
                    <Label htmlFor="di-edit-model">Model</Label>
                    <Input id="di-edit-model" value={diFormData.model} onChange={(e) => setDiFormData(f => ({ ...f, model: e.target.value }))} data-testid="input-di-edit-device-model" />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="di-edit-serial">Serial Number</Label>
                    <Input id="di-edit-serial" value={diFormData.serialNumber} onChange={(e) => setDiFormData(f => ({ ...f, serialNumber: e.target.value }))} data-testid="input-di-edit-device-serial" />
                  </div>
                  <div>
                    <Label htmlFor="di-edit-asset">Asset Tag</Label>
                    <Input id="di-edit-asset" value={diFormData.assetTag} onChange={(e) => setDiFormData(f => ({ ...f, assetTag: e.target.value }))} data-testid="input-di-edit-device-asset-tag" />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="di-edit-status">Status</Label>
                    <Select value={diFormData.status} onValueChange={(v) => setDiFormData(f => ({ ...f, status: v }))}>
                      <SelectTrigger data-testid="select-di-edit-device-status"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {DI_STATUSES.map(s => <SelectItem key={s} value={s}>{getDIStatusLabel(s)}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label htmlFor="di-edit-assign">Assign To Employee</Label>
                    <Select value={diFormData.assignedToUserId || "none"} onValueChange={(v) => setDiFormData(f => ({ ...f, assignedToUserId: v === "none" ? "" : v }))}>
                      <SelectTrigger data-testid="select-di-edit-device-assign"><SelectValue placeholder="Unassigned" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Unassigned</SelectItem>
                        {diAssignableUsers.map((u: any) => (
                          <SelectItem key={u.id} value={u.id}>{u.name} ({u.role})</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div>
                  <Label htmlFor="di-edit-notes">Notes</Label>
                  <Textarea id="di-edit-notes" value={diFormData.notes} onChange={(e) => setDiFormData(f => ({ ...f, notes: e.target.value }))} rows={2} data-testid="input-di-edit-device-notes" />
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setDiIsEditOpen(false)}>Cancel</Button>
                <Button onClick={diHandleSubmitEdit} disabled={!diFormData.name || diUpdateMutation.isPending} data-testid="button-di-submit-edit">
                  {diUpdateMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : null}
                  Save Changes
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          <AlertDialog open={diIsRetireConfirmOpen} onOpenChange={setDiIsRetireConfirmOpen}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Retire Device</AlertDialogTitle>
                <AlertDialogDescription>
                  Are you sure you want to retire "{diSelectedItem?.name}"? The device will be marked as retired but preserved in the inventory.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel data-testid="button-di-cancel-retire">Cancel</AlertDialogCancel>
                <AlertDialogAction
                  onClick={() => diSelectedItem && diRetireMutation.mutate(diSelectedItem.id)}
                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  data-testid="button-di-confirm-retire"
                >
                  Retire
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </TabsContent>
      </Tabs>

      {/* Edit Part Modal */}
      <Dialog open={isEditPartOpen} onOpenChange={setIsEditPartOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Edit Spare Part</DialogTitle>
            <DialogDescription>Update {selectedPart?.name}</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleUpdatePart} className="space-y-4 py-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="edit-part-code">Part Code *</Label>
                <Input id="edit-part-code" data-testid="input-edit-part-code" value={editPartCode} onChange={(e) => setEditPartCode(e.target.value)} required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-part-name">Name *</Label>
                <Input id="edit-part-name" data-testid="input-edit-part-name" value={editPartName} onChange={(e) => setEditPartName(e.target.value)} required />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="edit-part-model">Model</Label>
                <Input id="edit-part-model" data-testid="input-edit-model" value={editPartModel} onChange={(e) => setEditPartModel(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-part-serial">Serial Number</Label>
                <Input id="edit-part-serial" data-testid="input-edit-serial" value={editPartSerial} onChange={(e) => setEditPartSerial(e.target.value)} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="edit-part-category">Category</Label>
                <Select value={editPartCategory} onValueChange={setEditPartCategory}>
                  <SelectTrigger data-testid="select-edit-category"><SelectValue placeholder="Select category" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="laptop">Laptop</SelectItem>
                    <SelectItem value="pc">PC</SelectItem>
                    <SelectItem value="network">Network</SelectItem>
                    <SelectItem value="printer">Printer</SelectItem>
                    <SelectItem value="cable">Cable</SelectItem>
                    <SelectItem value="accessory">Accessory</SelectItem>
                    <SelectItem value="other">Other</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-part-cost">Unit Cost</Label>
                <Input id="edit-part-cost" data-testid="input-edit-unit-cost" type="number" step="0.01" value={editPartUnitCost} onChange={(e) => setEditPartUnitCost(e.target.value)} />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-part-minstock">Min Stock Level</Label>
              <Input id="edit-part-minstock" data-testid="input-edit-min-stock" type="number" min="0" value={editPartMinStock} onChange={(e) => setEditPartMinStock(e.target.value)} />
            </div>
            <DialogFooter>
              <Button type="submit" disabled={updatePartMutation.isPending} data-testid="button-update-part">
                {updatePartMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Update Part
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit Device Modal */}
      <Dialog open={isEditDeviceOpen} onOpenChange={setIsEditDeviceOpen}>
        <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit Device</DialogTitle>
            <DialogDescription>Update {selectedDevice?.name}</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleUpdateDevice} className="space-y-4 py-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="edit-device-name">Device Name *</Label>
                <Input id="edit-device-name" data-testid="input-edit-device-name" value={editDeviceName} onChange={(e) => setEditDeviceName(e.target.value)} required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-device-type">Type</Label>
                <Select value={editDeviceType} onValueChange={setEditDeviceType}>
                  <SelectTrigger data-testid="select-edit-device-type"><SelectValue placeholder="Select type" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="laptop">Laptop</SelectItem>
                    <SelectItem value="desktop">Desktop</SelectItem>
                    <SelectItem value="server">Server</SelectItem>
                    <SelectItem value="network">Network Device</SelectItem>
                    <SelectItem value="peripheral">Peripheral</SelectItem>
                    <SelectItem value="printer">Printer</SelectItem>
                    <SelectItem value="cctv">CCTV</SelectItem>
                    <SelectItem value="other">Other</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="edit-device-serial">Serial Number</Label>
                <Input id="edit-device-serial" data-testid="input-edit-device-serial" value={editDeviceSerial} onChange={(e) => setEditDeviceSerial(e.target.value)} placeholder="e.g. SN12345678" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-device-model">Model</Label>
                <Input id="edit-device-model" data-testid="input-edit-device-model" value={editDeviceModel} onChange={(e) => setEditDeviceModel(e.target.value)} placeholder="e.g. HP ProBook 450" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="edit-device-location">Location</Label>
                <Input id="edit-device-location" data-testid="input-edit-device-location" value={editDeviceLocation} onChange={(e) => setEditDeviceLocation(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-device-status">Status</Label>
                <Select value={editDeviceStatus} onValueChange={setEditDeviceStatus}>
                  <SelectTrigger data-testid="select-edit-device-status"><SelectValue placeholder="Select status" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="inactive">Inactive</SelectItem>
                    <SelectItem value="maintenance">Maintenance</SelectItem>
                    <SelectItem value="retired">Retired</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="edit-device-assigned">Assign To Employee</Label>
                <Popover open={isEmployeeComboboxOpen} onOpenChange={setIsEmployeeComboboxOpen}>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      role="combobox"
                      aria-expanded={isEmployeeComboboxOpen}
                      className="w-full justify-between h-11 rounded-xl border-border/80 font-normal"
                      data-testid="select-edit-device-assigned"
                    >
                      <span className="truncate">
                        {editDeviceAssignedTo
                          ? (() => {
                              const emp = assignableEmployees.find((u: any) => u.id === editDeviceAssignedTo);
                              return emp ? `${emp.fullName || emp.username} (${emp.role})` : "Select employee";
                            })()
                          : "Unassigned"}
                      </span>
                      <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
                    <Command>
                      <CommandInput placeholder="Search employee..." data-testid="input-search-employee" />
                      <CommandList>
                        <CommandEmpty>No employee found.</CommandEmpty>
                        <CommandGroup>
                          <CommandItem
                            value="unassigned"
                            onSelect={() => {
                              setEditDeviceAssignedTo("");
                              setIsEmployeeComboboxOpen(false);
                            }}
                          >
                            <Check className={cn("mr-2 h-4 w-4", !editDeviceAssignedTo ? "opacity-100" : "opacity-0")} />
                            Unassigned
                          </CommandItem>
                          {assignableEmployees.map((user: any) => (
                            <CommandItem
                              key={user.id}
                              value={`${user.fullName || user.username} ${user.role}`}
                              onSelect={() => {
                                setEditDeviceAssignedTo(user.id);
                                setIsEmployeeComboboxOpen(false);
                              }}
                            >
                              <Check className={cn("mr-2 h-4 w-4", editDeviceAssignedTo === user.id ? "opacity-100" : "opacity-0")} />
                              {user.fullName || user.username} ({user.role})
                            </CommandItem>
                          ))}
                        </CommandGroup>
                      </CommandList>
                    </Command>
                  </PopoverContent>
                </Popover>
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-device-branch">Branch</Label>
                <Select value={editDeviceBranchId || "no-branch"} onValueChange={(val) => setEditDeviceBranchId(val === "no-branch" ? "" : val)}>
                  <SelectTrigger data-testid="select-edit-device-branch"><SelectValue placeholder="Select branch" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="no-branch">No Branch</SelectItem>
                    {branches.map((branch) => (
                      <SelectItem key={branch.id} value={branch.id}>{branch.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-device-specs">Specifications</Label>
              <Textarea id="edit-device-specs" data-testid="input-edit-device-specs" placeholder="e.g. Intel i7, 16GB RAM, 512GB SSD" value={editDeviceSpecs} onChange={(e) => setEditDeviceSpecs(e.target.value)} rows={2} />
            </div>
            <DialogFooter>
              <Button type="submit" disabled={updateDeviceMutation.isPending} data-testid="button-update-device">
                {updateDeviceMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Update Device
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Adjust Stock Modal */}
      <Dialog open={isAdjustStockOpen} onOpenChange={setIsAdjustStockOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Adjust Stock</DialogTitle>
            <DialogDescription>
              {selectedPart?.name} - Current Qty: {selectedPart?.qtyAvailable}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleAdjustStock} className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Adjustment Type *</Label>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant={adjustType === 'IN' ? 'default' : 'outline'}
                  className="flex-1 gap-2"
                  onClick={() => setAdjustType('IN')}
                  data-testid="button-adjust-in"
                >
                  <ArrowUpCircle size={16} /> Stock In
                </Button>
                <Button
                  type="button"
                  variant={adjustType === 'OUT' ? 'default' : 'outline'}
                  className="flex-1 gap-2"
                  onClick={() => setAdjustType('OUT')}
                  data-testid="button-adjust-out"
                >
                  <ArrowDownCircle size={16} /> Stock Out
                </Button>
                <Button
                  type="button"
                  variant={adjustType === 'ADJUST' ? 'default' : 'outline'}
                  className="flex-1 gap-2"
                  onClick={() => setAdjustType('ADJUST')}
                  data-testid="button-adjust-set"
                >
                  <RefreshCw size={16} /> Set Qty
                </Button>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="adjust-qty">
                {adjustType === 'ADJUST' ? 'New Quantity *' : 'Quantity *'}
              </Label>
              <Input
                id="adjust-qty"
                data-testid="input-adjust-qty"
                type="number"
                min="1"
                value={adjustQuantity}
                onChange={(e) => setAdjustQuantity(e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="adjust-reason">Reason *</Label>
              <Textarea
                id="adjust-reason"
                data-testid="input-adjust-reason"
                placeholder="e.g. Used for repair ticket #TK123, Received from vendor, Inventory count adjustment"
                value={adjustReason}
                onChange={(e) => setAdjustReason(e.target.value)}
                required
              />
            </div>
            <DialogFooter>
              <Button type="submit" disabled={adjustStockMutation.isPending} data-testid="button-confirm-adjust">
                {adjustStockMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Confirm Adjustment
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <AlertDialog open={isDeleteConfirmOpen} onOpenChange={setIsDeleteConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Spare Part?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete "{selectedPart?.name}"? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid="button-cancel-delete">Cancel</AlertDialogCancel>
            <AlertDialogAction 
              onClick={handleConfirmDelete} 
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={deletePartMutation.isPending}
              data-testid="button-confirm-delete"
            >
              {deletePartMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete Device Confirmation */}
      <AlertDialog open={isDeleteDeviceConfirmOpen} onOpenChange={setIsDeleteDeviceConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Device?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete "{selectedDevice?.name}"? This action cannot be undone and will remove all associated data.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid="button-cancel-delete-device">Cancel</AlertDialogCancel>
            <AlertDialogAction 
              onClick={handleConfirmDeleteDevice} 
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={deleteDeviceMutation.isPending}
              data-testid="button-confirm-delete-device"
            >
              {deleteDeviceMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </DashboardLayout>
  );
}
