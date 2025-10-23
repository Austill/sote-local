import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { supabase } from '@/integrations/supabase/client';
import { formatCurrency } from '@/utils/currencyFormat';
import { FileText, Download, CalendarIcon } from 'lucide-react';
import { format } from 'date-fns';
import { useToast } from '@/hooks/use-toast';
import { exportToExcel, exportToCSV } from '@/utils/exportUtils';

interface BSRow {
  section: string;
  code: string;
  name: string;
  amount: number;
}

export const BalanceSheetModule: React.FC = () => {
  const [data, setData] = useState<BSRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [asOfDate, setAsOfDate] = useState<Date>(new Date());
  const { toast } = useToast();

  useEffect(() => {
    loadBalanceSheet();
  }, [asOfDate]);

  const loadBalanceSheet = async () => {
    setLoading(true);
    try {
      // Ensure we don't query future dates
      const queryDate = asOfDate > new Date() ? new Date() : asOfDate;
      
      const { data: bsData, error } = await supabase.rpc('v_balance_sheet', {
        p_asof: format(queryDate, 'yyyy-MM-dd'),
      });

      if (error) throw error;
      setData(bsData || []);
    } catch (error: any) {
      toast({
        title: 'Error loading balance sheet',
        description: error.message,
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  const sections = ['Assets', 'Liabilities', 'Equity'];
  const sectionTotals = sections.map(section => ({
    section,
    total: data.filter(r => r.section === section).reduce((sum, r) => sum + r.amount, 0),
  }));

  const totalAssets = sectionTotals.find(s => s.section === 'Assets')?.total || 0;
  const totalLiabilities = sectionTotals.find(s => s.section === 'Liabilities')?.total || 0;
  const totalEquity = sectionTotals.find(s => s.section === 'Equity')?.total || 0;
  const liabilitiesPlusEquity = totalLiabilities + totalEquity;
  const balanced = Math.abs(totalAssets - liabilitiesPlusEquity) < 0.01;

  const handleExport = async () => {
    if (data.length === 0) {
      toast({
        title: 'No data to export',
        description: 'There is no balance sheet data to export',
        variant: 'destructive',
      });
      return;
    }

    setExporting(true);
    try {
      // Ensure we don't export future dates
      const exportDate = asOfDate > new Date() ? new Date() : asOfDate;
      
      const exportData: any[] = [];

      // Assets section
      exportData.push({
        'Section': 'ASSETS',
        'Code': '',
        'Account Name': '',
        'Amount (KES)': ''
      });
      
      data.filter(r => r.section === 'Assets').forEach(row => {
        exportData.push({
          'Section': '',
          'Code': row.code,
          'Account Name': row.name,
          'Amount (KES)': row.amount.toFixed(2)
        });
      });
      
      exportData.push({
        'Section': '',
        'Code': '',
        'Account Name': 'Total Assets',
        'Amount (KES)': totalAssets.toFixed(2)
      });

      // Empty row
      exportData.push({
        'Section': '',
        'Code': '',
        'Account Name': '',
        'Amount (KES)': ''
      });

      // Liabilities section
      exportData.push({
        'Section': 'LIABILITIES',
        'Code': '',
        'Account Name': '',
        'Amount (KES)': ''
      });
      
      data.filter(r => r.section === 'Liabilities').forEach(row => {
        exportData.push({
          'Section': '',
          'Code': row.code,
          'Account Name': row.name,
          'Amount (KES)': row.amount.toFixed(2)
        });
      });
      
      exportData.push({
        'Section': '',
        'Code': '',
        'Account Name': 'Total Liabilities',
        'Amount (KES)': totalLiabilities.toFixed(2)
      });

      // Empty row
      exportData.push({
        'Section': '',
        'Code': '',
        'Account Name': '',
        'Amount (KES)': ''
      });

      // Equity section
      exportData.push({
        'Section': 'EQUITY',
        'Code': '',
        'Account Name': '',
        'Amount (KES)': ''
      });
      
      data.filter(r => r.section === 'Equity').forEach(row => {
        exportData.push({
          'Section': '',
          'Code': row.code,
          'Account Name': row.name,
          'Amount (KES)': row.amount.toFixed(2)
        });
      });
      
      exportData.push({
        'Section': '',
        'Code': '',
        'Account Name': 'Total Equity',
        'Amount (KES)': totalEquity.toFixed(2)
      });

      // Empty row
      exportData.push({
        'Section': '',
        'Code': '',
        'Account Name': '',
        'Amount (KES)': ''
      });

      // Totals
      exportData.push({
        'Section': '',
        'Code': '',
        'Account Name': 'Total Liabilities + Equity',
        'Amount (KES)': liabilitiesPlusEquity.toFixed(2)
      });

      exportData.push({
        'Section': '',
        'Code': '',
        'Account Name': balanced ? 'BALANCED ✓' : `DIFFERENCE: ${Math.abs(totalAssets - liabilitiesPlusEquity).toFixed(2)}`,
        'Amount (KES)': ''
      });

      const exportConfig = {
        title: 'Balance Sheet',
        subtitle: `As of ${format(exportDate, 'MMMM d, yyyy')}`,
        data: exportData,
        columns: [
          { key: 'Section', header: 'Section', width: 15 },
          { key: 'Code', header: 'Code', width: 12 },
          { key: 'Account Name', header: 'Account Name', width: 30 },
          { key: 'Amount (KES)', header: 'Amount (KES)', width: 15 }
        ],
        filename: `balance_sheet_${format(exportDate, 'yyyy-MM-dd')}`
      };

      try {
        exportToExcel(exportConfig);
        toast({
          title: 'Export successful',
          description: 'Balance sheet exported to Excel',
        });
      } catch (excelError) {
        console.error('Excel export failed, trying CSV:', excelError);
        exportToCSV(exportConfig);
        toast({
          title: 'Export successful',
          description: 'Balance sheet exported to CSV (Excel export failed)',
        });
      }
    } catch (error: any) {
      console.error('Export error:', error);
      toast({
        title: 'Export failed',
        description: error.message || 'Failed to export balance sheet',
        variant: 'destructive',
      });
    } finally {
      setExporting(false);
    }
  };

  const handleDateSelect = (date: Date | undefined) => {
    if (date) {
      // Prevent selecting future dates
      if (date > new Date()) {
        toast({
          title: 'Invalid date',
          description: 'Cannot select a future date for balance sheet',
          variant: 'destructive',
        });
        return;
      }
      setAsOfDate(date);
    }
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5" />
              Balance Sheet
            </CardTitle>
            <CardDescription>
              As of {format(asOfDate, 'MMMM d, yyyy')} | {balanced ? '✓ Balanced' : '✗ Not Balanced'}
            </CardDescription>
          </div>
          <div className="flex gap-2">
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" size="sm">
                  <CalendarIcon className="h-4 w-4 mr-2" />
                  {format(asOfDate, 'MMM d, yyyy')}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="end">
                <Calendar
                  mode="single"
                  selected={asOfDate}
                  onSelect={handleDateSelect}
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
          <div className="grid grid-cols-2 gap-6">
            <div className="space-y-4">
              <div className="border rounded-lg overflow-hidden">
                <div className="bg-muted px-4 py-2 font-semibold">Assets</div>
                <Table>
                  <TableBody>
                    {data.filter(r => r.section === 'Assets').map((row) => (
                      <TableRow key={row.code}>
                        <TableCell className="font-mono text-sm w-20">{row.code}</TableCell>
                        <TableCell>{row.name}</TableCell>
                        <TableCell className="text-right font-mono">
                          {formatCurrency(row.amount)}
                        </TableCell>
                      </TableRow>
                    ))}
                    <TableRow className="font-bold bg-muted">
                      <TableCell colSpan={2}>Total Assets</TableCell>
                      <TableCell className="text-right font-mono">
                        {formatCurrency(totalAssets)}
                      </TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </div>
            </div>

            <div className="space-y-4">
              <div className="border rounded-lg overflow-hidden">
                <div className="bg-muted px-4 py-2 font-semibold">Liabilities</div>
                <Table>
                  <TableBody>
                    {data.filter(r => r.section === 'Liabilities').map((row) => (
                      <TableRow key={row.code}>
                        <TableCell className="font-mono text-sm w-20">{row.code}</TableCell>
                        <TableCell>{row.name}</TableCell>
                        <TableCell className="text-right font-mono">
                          {formatCurrency(row.amount)}
                        </TableCell>
                      </TableRow>
                    ))}
                    <TableRow className="font-semibold bg-muted/50">
                      <TableCell colSpan={2}>Total Liabilities</TableCell>
                      <TableCell className="text-right font-mono">
                        {formatCurrency(totalLiabilities)}
                      </TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </div>

              <div className="border rounded-lg overflow-hidden">
                <div className="bg-muted px-4 py-2 font-semibold">Equity</div>
                <Table>
                  <TableBody>
                    {data.filter(r => r.section === 'Equity').map((row) => (
                      <TableRow key={row.code}>
                        <TableCell className="font-mono text-sm w-20">{row.code}</TableCell>
                        <TableCell>{row.name}</TableCell>
                        <TableCell className="text-right font-mono">
                          {formatCurrency(row.amount)}
                        </TableCell>
                      </TableRow>
                    ))}
                    <TableRow className="font-semibold bg-muted/50">
                      <TableCell colSpan={2}>Total Equity</TableCell>
                      <TableCell className="text-right font-mono">
                        {formatCurrency(totalEquity)}
                      </TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </div>

              <div className="border-2 border-primary rounded-lg p-4 bg-muted">
                <div className="flex justify-between font-bold text-lg">
                  <span>Total Liabilities + Equity:</span>
                  <span className="font-mono">{formatCurrency(liabilitiesPlusEquity)}</span>
                </div>
                {!balanced && (
                  <div className="text-destructive text-sm mt-2">
                    Difference: {formatCurrency(Math.abs(totalAssets - liabilitiesPlusEquity))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
};
