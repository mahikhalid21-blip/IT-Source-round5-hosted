import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import EngineerLayout from "@/components/layout/EngineerLayout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { 
  MapPin, Clock, LogIn, LogOut, Loader2, AlertCircle, 
  History, Calendar, Timer, Navigation, Download
} from "lucide-react";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { format, formatDistanceToNow } from "date-fns";
import { toast } from "sonner";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface AttendanceRecord {
  id: string;
  engineerId: string;
  checkInTime: string;
  checkOutTime: string | null;
  checkInLatitude: string | null;
  checkInLongitude: string | null;
  checkInAddress: string | null;
  checkOutLatitude: string | null;
  checkOutLongitude: string | null;
  checkOutAddress: string | null;
  totalHours: string | null;
  notes: string | null;
  createdAt: string;
}

interface LocationData {
  latitude: number | null;
  longitude: number | null;
  address: string | null;
  error: string | null;
  loading: boolean;
}

export default function EngineerAttendance() {
  const currentUser = useCurrentUser();
  const queryClient = useQueryClient();
  const [notes, setNotes] = useState("");
  const [location, setLocation] = useState<LocationData>({
    latitude: null,
    longitude: null,
    address: null,
    error: null,
    loading: false,
  });

  const { data: activeAttendance, isLoading: isLoadingActive } = useQuery<AttendanceRecord | null>({
    queryKey: ["/api/engineer/attendance/active"],
    queryFn: async () => {
      const res = await fetch("/api/engineer/attendance/active", { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch active attendance");
      return res.json();
    },
    refetchInterval: 30000,
  });

  const { data: attendanceHistory = [], isLoading: isLoadingHistory } = useQuery<AttendanceRecord[]>({
    queryKey: ["/api/engineer/attendance"],
    queryFn: async () => {
      const res = await fetch("/api/engineer/attendance?limit=30", { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch attendance history");
      return res.json();
    },
  });

  const getCurrentLocation = () => {
    setLocation(prev => ({ ...prev, loading: true, error: null }));
    
    if (!navigator.geolocation) {
      setLocation(prev => ({
        ...prev,
        loading: false,
        error: "Geolocation is not supported by your browser",
      }));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const { latitude, longitude } = position.coords;
        
        let address = null;
        try {
          const response = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}`
          );
          const data = await response.json();
          address = data.display_name || null;
        } catch (e) {
          console.log("Could not fetch address");
        }

        setLocation({
          latitude,
          longitude,
          address,
          error: null,
          loading: false,
        });
      },
      (error) => {
        let errorMessage = "Unable to get your location";
        switch (error.code) {
          case error.PERMISSION_DENIED:
            errorMessage = "Location access denied. Please enable location permissions.";
            break;
          case error.POSITION_UNAVAILABLE:
            errorMessage = "Location information unavailable.";
            break;
          case error.TIMEOUT:
            errorMessage = "Location request timed out.";
            break;
        }
        setLocation({
          latitude: null,
          longitude: null,
          address: null,
          error: errorMessage,
          loading: false,
        });
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  useEffect(() => {
    getCurrentLocation();
  }, []);

  const checkInMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/engineer/attendance/check-in", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          latitude: location.latitude,
          longitude: location.longitude,
          address: location.address,
          notes: notes.trim() || null,
        }),
      });
      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.error || "Failed to check in");
      }
      return res.json();
    },
    onSuccess: () => {
      toast.success("Checked in successfully!");
      setNotes("");
      queryClient.invalidateQueries({ queryKey: ["/api/engineer/attendance"] });
      queryClient.invalidateQueries({ queryKey: ["/api/engineer/attendance/active"] });
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });

  const checkOutMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/engineer/attendance/check-out", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          latitude: location.latitude,
          longitude: location.longitude,
          address: location.address,
          notes: notes.trim() || null,
        }),
      });
      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.error || "Failed to check out");
      }
      return res.json();
    },
    onSuccess: () => {
      toast.success("Checked out successfully!");
      setNotes("");
      queryClient.invalidateQueries({ queryKey: ["/api/engineer/attendance"] });
      queryClient.invalidateQueries({ queryKey: ["/api/engineer/attendance/active"] });
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });

  const isCheckedIn = !!activeAttendance;
  const isLoading = isLoadingActive || isLoadingHistory;

  if (isLoading) {
    return (
      <EngineerLayout>
        <div className="flex items-center justify-center h-64">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      </EngineerLayout>
    );
  }

  return (
    <EngineerLayout>
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-foreground" data-testid="page-title">Attendance</h1>
          <p className="text-muted-foreground mt-1">Track your work hours with GPS location</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <Card className="card-odoo mb-6" data-testid="card-check-in-out">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Clock className="h-5 w-5" />
                {isCheckedIn ? "Currently Checked In" : "Check In"}
              </CardTitle>
              <CardDescription>
                {isCheckedIn 
                  ? `Working since ${format(new Date(activeAttendance.checkInTime), "PPp")}`
                  : "Record your start time with GPS location"
                }
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {isCheckedIn && activeAttendance && (
                <div className="bg-green-50 border border-green-200 rounded-lg p-4 mb-4">
                  <div className="flex items-center gap-2 text-green-700 font-medium mb-2">
                    <Timer className="h-4 w-4" />
                    Working Time: {formatDistanceToNow(new Date(activeAttendance.checkInTime))}
                  </div>
                  {activeAttendance.checkInAddress && (
                    <div className="flex items-start gap-2 text-sm text-green-600">
                      <MapPin className="h-4 w-4 mt-0.5 flex-shrink-0" />
                      <span>Check-in location: {activeAttendance.checkInAddress}</span>
                    </div>
                  )}
                </div>
              )}

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium">Current Location</span>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={getCurrentLocation}
                    disabled={location.loading}
                    data-testid="btn-refresh-location"
                  >
                    {location.loading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Navigation className="h-4 w-4" />
                    )}
                    <span className="ml-2">Refresh</span>
                  </Button>
                </div>

                {location.error ? (
                  <div className="flex items-center gap-2 text-amber-600 text-sm bg-amber-50 p-3 rounded-lg">
                    <AlertCircle className="h-4 w-4" />
                    {location.error}
                  </div>
                ) : location.latitude && location.longitude ? (
                  <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
                    <div className="flex items-center gap-2 text-blue-700 text-sm">
                      <MapPin className="h-4 w-4" />
                      <span>{location.address || `${location.latitude.toFixed(6)}, ${location.longitude.toFixed(6)}`}</span>
                    </div>
                  </div>
                ) : null}

                <div>
                  <label className="text-sm font-medium mb-2 block">Notes (optional)</label>
                  <Textarea
                    placeholder={isCheckedIn ? "Add check-out notes..." : "Add check-in notes..."}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    rows={2}
                    data-testid="input-notes"
                  />
                </div>

                {isCheckedIn ? (
                  <Button
                    className="w-full"
                    variant="destructive"
                    size="lg"
                    onClick={() => checkOutMutation.mutate()}
                    disabled={checkOutMutation.isPending}
                    data-testid="btn-check-out"
                  >
                    {checkOutMutation.isPending ? (
                      <Loader2 className="h-4 w-4 animate-spin mr-2" />
                    ) : (
                      <LogOut className="h-4 w-4 mr-2" />
                    )}
                    Check Out
                  </Button>
                ) : (
                  <Button
                    className="w-full"
                    size="lg"
                    onClick={() => checkInMutation.mutate()}
                    disabled={checkInMutation.isPending}
                    data-testid="btn-check-in"
                  >
                    {checkInMutation.isPending ? (
                      <Loader2 className="h-4 w-4 animate-spin mr-2" />
                    ) : (
                      <LogIn className="h-4 w-4 mr-2" />
                    )}
                    Check In
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        </div>

        <div>
          <Card className="card-odoo" data-testid="card-stats">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Calendar className="h-5 w-5" />
                This Month
              </CardTitle>
            </CardHeader>
            <CardContent>
              {(() => {
                const now = new Date();
                const thisMonth = attendanceHistory.filter(a => {
                  const checkIn = new Date(a.checkInTime);
                  return checkIn.getMonth() === now.getMonth() && checkIn.getFullYear() === now.getFullYear();
                });
                const totalHours = thisMonth.reduce((sum, a) => sum + (parseFloat(a.totalHours || "0")), 0);
                const daysWorked = new Set(thisMonth.map(a => format(new Date(a.checkInTime), "yyyy-MM-dd"))).size;

                return (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">Days Worked</span>
                      <span className="text-xl font-bold" data-testid="stat-days-worked">{daysWorked}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">Total Hours</span>
                      <span className="text-xl font-bold" data-testid="stat-total-hours">{totalHours.toFixed(1)}h</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">Avg Hours/Day</span>
                      <span className="text-xl font-bold" data-testid="stat-avg-hours">
                        {daysWorked > 0 ? (totalHours / daysWorked).toFixed(1) : "0.0"}h
                      </span>
                    </div>
                  </div>
                );
              })()}
            </CardContent>
          </Card>
        </div>
      </div>

      <Card className="card-odoo mt-6" data-testid="card-history">
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <History className="h-5 w-5" />
                Attendance History
              </CardTitle>
              <CardDescription>Your recent check-in/check-out records</CardDescription>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                window.location.href = "/api/engineer/attendance/export";
              }}
              disabled={attendanceHistory.length === 0}
              data-testid="btn-export-excel"
            >
              <Download className="h-4 w-4 mr-2" />
              Export to Excel
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {attendanceHistory.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              No attendance records yet. Check in to start tracking your hours.
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Check In</TableHead>
                  <TableHead>Check Out</TableHead>
                  <TableHead>Hours</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {attendanceHistory.map((record) => (
                  <TableRow key={record.id} data-testid={`row-attendance-${record.id}`}>
                    <TableCell className="font-medium">
                      {format(new Date(record.checkInTime), "MMM dd, yyyy")}
                    </TableCell>
                    <TableCell>
                      <div className="space-y-1">
                        <div>{format(new Date(record.checkInTime), "hh:mm a")}</div>
                        {record.checkInAddress && (
                          <div className="text-xs text-muted-foreground flex items-center gap-1">
                            <MapPin className="h-3 w-3" />
                            {record.checkInAddress.substring(0, 40)}...
                          </div>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      {record.checkOutTime ? (
                        <div className="space-y-1">
                          <div>{format(new Date(record.checkOutTime), "hh:mm a")}</div>
                          {record.checkOutAddress && (
                            <div className="text-xs text-muted-foreground flex items-center gap-1">
                              <MapPin className="h-3 w-3" />
                              {record.checkOutAddress.substring(0, 40)}...
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell>
                      {record.totalHours ? (
                        <span className="font-medium">{parseFloat(record.totalHours).toFixed(1)}h</span>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell>
                      {record.checkOutTime ? (
                        <Badge variant="secondary">Completed</Badge>
                      ) : (
                        <Badge className="bg-green-500">Active</Badge>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </EngineerLayout>
  );
}
