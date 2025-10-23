import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { supabase } from '@/integrations/supabase/client';
import { formatCurrency } from '@/utils/currencyFormat';
import { Receipt, Download, CalendarIcon } from 'lucide-react';
import { format, startOfMonth } from 'date-fns';
import { useToast } from '@/hooks/use-toast';
import { DateRange } from 'react-day-picker';
import { exportToExcel, exportToCSV } from '@/utils/exportUtils';

interface VATRow {
  side: string;
  code: string;
  name: string;
  amount: number;
}

export const VATReturnModule: React.FC = () => {
  const [data, setData] = useState<VATRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [dateRange, setDateRange] = useState<DateRange>({
    from: startOfMonth(new Date()),
    to: new Date(),
  });
  const { toast } = useToast();

  useEffect(() => {
    loadVAT();
  }, [dateRange]);

  const loadVAT = async () => {
    setLoading(true);
    try {
      if (!dateRange.from || !dateRange.to) return;

      // Ensure we don't query future dates
      const endDate = dateRange.to > new Date() ? new Date() : dateRange.to;
      const startDate = dateRange.from > new Date() ? new Date() : dateRange.from;

      const { data: vatData, error } = await supabase.rpc('v_vat_return', {
        p_start: format(startDate, 'yyyy-MM-dd'),
        p_end: format(endDate, 'yyyy-MM-dd'),
      });

      if (error) throw error;
      setData(vatData || []);
    } catch (error: any) {
      toast({
        title: 'Error loading VAT return',
        description: error.message,
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  const outputVAT = data.filter(r => r.side === 'Output').reduce((sum, r) => sum + r.amount, 0);
  const inputVAT = data.filter(r => r.side === 'Input').reduce((sum, r) => sum + r.amount, 0);
  const netVAT = outputVAT - inputVAT;

  const handleExport = async () => {
    if (data.length === 0) {
      toast({
        title: 'No data to export',
        description: 'There is no VAT data to export',
        variant: 'destructive',
      });
      return;
    }

    if (!dateRange.from || !dateRange.to) {
      toast({
        title: 'Invalid date range',
        description: 'Please select a valid date range',
        variant: 'destructive',
      });
      return;
    }

    setExporting(true);
    try {
      // Ensure we don't export future dates
      const endDate = dateRange.to > new Date() ? new Date() : dateRange.to;
      const startDate = dateRange.from > new Date() ? new Date() : dateRange.from;

      const exportData: any[] = [];

      // Output VAT section
      exportData.push({
        'Type': 'OUTPUT VAT (SALES)',
        'Code': '',
        'Account Name': '',
        'Amount (KES)': ''
      });

      data.filter(r => r.side === 'Output').forEach(row => {
        exportData.push({
          'Type': '',
          'Code': row.code,
          'Account Name': row.name,
          'Amount (KES)': row.amount.toFixed(2)
        });
      });

      exportData.push({
        'Type': '',
        'Code': '',
        'Account Name': 'Total Output VAT',
        'Amount (KES)': outputVAT.toFixed(2)
      });

      // Empty row
      exportData.push({
        'Type': '',
        'Code': '',
        'Account Name': '',
        'Amount (KES)': ''
      });

      // Input VAT section
      exportData.push({
        'Type': 'INPUT VAT (PURCHASES)',
        'Code': '',
        'Account Name': '',
        'Amount (KES)': ''
      });

      data.filter(r => r.side === 'Input').forEach(row => {
        exportData.push({
          'Type': '',
          'Code': row.code,
          'Account Name': row.name,
          'Amount (KES)': row.amount.toFixed(2)
        });
      });

      exportData.push({
        'Type': '',
        'Code': '',
        'Account Name': 'Total Input VAT',
        'Amount (KES)': inputVAT.toFixed(2)
      });

      // Empty row
      exportData.push({
        'Type': '',
        'Code': '',
        'Account Name': '',
        'Amount (KES)': ''
      });

      // Summary
      exportData.push({
        'Type': 'SUMMARY',
        'Code': '',
        'Account Name': '',
        'Amount (KES)': ''
      });

      exportData.push({
        'Type': '',
        'Code': '',
        'Account Name': 'Output VAT',
        'Amount (KES)': outputVAT.toFixed(2)
      });

      exportData.push({
        'Type': '',
        'Code': '',
        'Account Name': 'Less: Input VAT',
        'Amount (KES)': `(${inputVAT.toFixed(2)})`
      });

      exportData.push({
        'Type': '',
        'Code': '',
        'Account Name': netVAT >= 0 ? 'VAT Payable to KRA' : 'VAT Refundable',
        'Amount (KES)': Math.abs(netVAT).toFixed(2)
      });

      const exportConfig = {
        title: 'VAT Return (16%)',
        subtitle: `Period: ${format(startDate, 'MMM d, yyyy')} - ${format(endDate, 'MMM d, yyyy')}`,
        data: exportData,
        columns: [
          { key: 'Type', header: 'Type', width: 20 },
          { key: 'Code', header: 'Code', width: 12 },
          { key: 'Account Name', header: 'Account Name', width: 30 },
          { key: 'Amount (KES)', header: 'Amount (KES)', width: 15 }
        ],
        filename: `vat_return_${format(startDate, 'yyyy-MM-dd')}_to_${format(endDate, 'yyyy-MM-dd')}`
      };

      try {
        exportToExcel(exportConfig);
        toast({
          title: 'Export successful',
          description: 'VAT return exported to Excel',
        });
      } catch (excelError) {
        console.error('Excel export failed, trying CSV:', excelError);
        exportToCSV(exportConfig);
        toast({
          title: 'Export successful',
          description: 'VAT return exported to CSV (Excel export failed)',
        });
      }
    } catch (error: any) {
      console.error('Export error:', error);
      toast({
        title: 'Export failed',
        description: error.message || 'Failed to export VAT return',
        variant: 'destructive',
      });
    } finally {
      setExporting(false);
    }
  };

  const handleDateSelect = (range: DateRange | undefined) => {
    if (range) {
      // Prevent selecting future dates
      const today = new Date();
      let from = range.from;
      let to = range.to;

      if (from && from > today) {
        toast({
          title: 'Invalid date',
          description: 'Cannot select future dates for VAT return',
          variant: 'destructive',
        });
        return;
      }

      if (to && to > today) {
        to = today;
      }

      setDateRange({ from, to });
    }
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Receipt className="h-5 w-5" />
              VAT Return (16%)
            </CardTitle>
            <CardDescription>
              {dateRange.from && dateRange.to
                ? `${format(dateRange.from, 'MMM d, yyyy')} - ${format(dateRange.to, 'MMM d, yyyy')}`
                : 'Select date range'}
            </CardDescription>
          </div>
          <div className="flex gap-2">
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" size="sm">
                  <CalendarIcon className="h-4 w-4 mr-2" />
                  Period
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="end">
                <Calendar
                  mode="range"
                  selected={dateRange}
                  onSelect={handleDateSelect}
                  numberOfMonths={2}
                  disabled={(date) => date > new Date()}
                  initialFocus
                />
              </PopoverContent>
            </Popover>
            <Button 
              variant="outline" 
              size="sm"
              onClick={handleExport}
              disabled={exporting || loading}
            >
              <Download className="h-4 w-4 mr-2" />
              {exporting ? 'Exporting...' : 'Export Excel'}
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="text-center py-8 text-muted-foreground">Loading...</div>
        ) : (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-6">
              <Card className="border-2">
                <CardHeader className="pb-3">
                  <CardTitle className="text-base">Output VAT (Sales)</CardTitle>
                  <CardDescription>VAT collected from customers</CardDescription>
                </CardHeader>
                <CardContent>
                  <Table>
                    <TableBody>
                      {data.filter(r => r.side === 'Output').map((row) => (
                        <TableRow key={row.code}>
                          <TableCell className="font-mono text-sm">{row.code}</TableCell>
                          <TableCell>{row.name}</TableCell>
                          <TableCell className="text-right font-mono">
                            {formatCurrency(row.amount)}
                          </TableCell>
                        </TableRow>
                      ))}
                      <TableRow className="font-bold bg-muted">
                        <TableCell colSpan={2}>Total Output VAT</TableCell>
                        <TableCell className="text-right font-mono">
                          {formatCurrency(outputVAT)}
                        </TableCell>
                      </TableRow>
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>

              <Card className="border-2">
                <CardHeader className="pb-3">
                  <CardTitle className="text-base">Input VAT (Purchases)</CardTitle>
                  <CardDescription>VAT paid to suppliers</CardDescription>
                </CardHeader>
                <CardContent>
                  <Table>
                    <TableBody>
                      {data.filter(r => r.side === 'Input').map((row) => (
                        <TableRow key={row.code}>
                          <TableCell className="font-mono text-sm">{row.code}</TableCell>
                          <TableCell>{row.name}</TableCell>
                          <TableCell className="text-right font-mono">
                            {formatCurrency(row.amount)}
                          </TableCell>
                        </TableRow>
                      ))}
                      <TableRow className="font-bold bg-muted">
                        <TableCell colSpan={2}>Total Input VAT</TableCell>
                        <TableCell className="text-right font-mono">
                          {formatCurrency(inputVAT)}
                        </TableCell>
                      </TableRow>
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            </div>

            <Card className="border-2 border-primary">
              <CardContent className="pt-6">
                <div className="space-y-2">
                  <div className="flex justify-between text-lg">
                    <span>Output VAT:</span>
                    <span className="font-mono">{formatCurrency(outputVAT)}</span>
                  </div>
                  <div className="flex justify-between text-lg">
                    <span>Less: Input VAT:</span>
                    <span className="font-mono">({formatCurrency(inputVAT)})</span>
                  </div>
                  <div className="border-t-2 border-primary pt-2 flex justify-between text-xl font-bold">
                    <span>{netVAT >= 0 ? 'VAT Payable to KRA:' : 'VAT Refundable:'}</span>
                    <span className={`font-mono ${netVAT >= 0 ? 'text-destructive' : 'text-green-600'}`}>
                      {formatCurrency(Math.abs(netVAT))}
                    </span>
                  </div>
                  {dateRange.to && (
                    <div className="text-sm text-muted-foreground text-right">
                      Due Date: {format(new Date(dateRange.to.getFullYear(), dateRange.to.getMonth() + 1, 20), 'MMM d, yyyy')}
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
        )}
      </CardContent>
    </Card>
  );
};
