import React, { useEffect, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { supabase } from '@/integrations/supabase/client';
import { formatCurrency } from '@/utils/currencyFormat';
import { FileSpreadsheet, Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { exportToExcel, exportToCSV } from '@/utils/exportUtils';
import { format } from 'date-fns';

interface TrialBalanceRow {
  code: string;
  name: string;
  type: string;
  dr: number;
  cr: number;
  balance: number;
}

export const TrialBalanceModule: React.FC = () => {
  const [data, setData] = useState<TrialBalanceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    loadTrialBalance();
  }, []);

  const loadTrialBalance = async () => {
    try {
      const { data: tbData, error } = await supabase
        .from('v_trial_balance')
        .select('*')
        .order('code');

      if (error) throw error;
      setData(tbData || []);
    } catch (error: any) {
      toast({
        title: 'Error loading trial balance',
        description: error.message,
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  const totals = data.reduce((acc, row) => ({
    dr: acc.dr + (row.dr || 0),
    cr: acc.cr + (row.cr || 0),
  }), { dr: 0, cr: 0 });

  const isBalanced = Math.abs(totals.dr - totals.cr) < 0.01;

  const handleExport = async () => {
    if (data.length === 0) {
      toast({
        title: 'No data to export',
        description: 'There is no trial balance data to export',
        variant: 'destructive',
      });
      return;
    }

    setExporting(true);
    try {
      // Prepare export data
      const exportData = data.map(row => ({
        'Account Code': row.code,
        'Account Name': row.name,
        'Account Type': row.type,
        'Debit': row.dr > 0 ? row.dr.toFixed(2) : '',
        'Credit': row.cr > 0 ? row.cr.toFixed(2) : '',
        'Balance': Math.abs(row.balance).toFixed(2),
        'Balance Type': row.balance < 0 ? 'CR' : row.balance > 0 ? 'DR' : ''
      }));

      // Add totals row
      exportData.push({
        'Account Code': '',
        'Account Name': 'TOTALS',
        'Account Type': '',
        'Debit': totals.dr.toFixed(2),
        'Credit': totals.cr.toFixed(2),
        'Balance': isBalanced ? 'BALANCED' : `DIFF: ${Math.abs(totals.dr - totals.cr).toFixed(2)}`,
        'Balance Type': ''
      });

      const exportConfig = {
        title: 'Trial Balance',
        subtitle: `Generated on ${format(new Date(), 'MMMM d, yyyy')}`,
        data: exportData,
        columns: [
          { key: 'Account Code', header: 'Account Code', width: 15 },
          { key: 'Account Name', header: 'Account Name', width: 30 },
          { key: 'Account Type', header: 'Account Type', width: 15 },
          { key: 'Debit', header: 'Debit (KES)', width: 15 },
          { key: 'Credit', header: 'Credit (KES)', width: 15 },
          { key: 'Balance', header: 'Balance (KES)', width: 15 },
          { key: 'Balance Type', header: 'Type', width: 10 }
        ],
        filename: `trial_balance_${format(new Date(), 'yyyy-MM-dd')}`
      };

      try {
        exportToExcel(exportConfig);
        toast({
          title: 'Export successful',
          description: 'Trial balance exported to Excel',
        });
      } catch (excelError) {
        console.error('Excel export failed, trying CSV:', excelError);
        // Fallback to CSV if Excel fails
        exportToCSV(exportConfig);
        toast({
          title: 'Export successful',
          description: 'Trial balance exported to CSV (Excel export failed)',
        });
      }
    } catch (error: any) {
      console.error('Export error:', error);
      toast({
        title: 'Export failed',
        description: error.message || 'Failed to export trial balance',
        variant: 'destructive',
      });
    } finally {
      setExporting(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <FileSpreadsheet className="h-5 w-5" />
              Trial Balance
            </CardTitle>
            <CardDescription>
              Summary of all account balances | {isBalanced ? '✓ Balanced' : '✗ Not Balanced'}
            </CardDescription>
          </div>
          <Button 
            variant="outline" 
            size="sm" 
            disabled={exporting || loading}
            onClick={handleExport}
          >
            <Download className="h-4 w-4 mr-2" />
            {exporting ? 'Exporting...' : 'Export Excel'}
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="text-center py-8 text-muted-foreground">Loading...</div>
        ) : (
          <div className="border rounded-lg overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Code</TableHead>
                  <TableHead>Account Name</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead className="text-right">Debit</TableHead>
                  <TableHead className="text-right">Credit</TableHead>
                  <TableHead className="text-right">Balance</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.map((row) => (
                  <TableRow key={row.code}>
                    <TableCell className="font-mono text-sm">{row.code}</TableCell>
                    <TableCell>{row.name}</TableCell>
                    <TableCell>
                      <span className="text-xs px-2 py-1 rounded bg-secondary">
                        {row.type}
                      </span>
                    </TableCell>
                    <TableCell className="text-right font-mono">
                      {row.dr > 0 ? formatCurrency(row.dr) : '-'}
                    </TableCell>
                    <TableCell className="text-right font-mono">
                      {row.cr > 0 ? formatCurrency(row.cr) : '-'}
                    </TableCell>
                    <TableCell className="text-right font-mono font-semibold">
                      {formatCurrency(Math.abs(row.balance))}
                      {row.balance < 0 ? ' CR' : row.balance > 0 ? ' DR' : ''}
                    </TableCell>
                  </TableRow>
                ))}
                <TableRow className="bg-muted font-bold">
                  <TableCell colSpan={3}>TOTALS</TableCell>
                  <TableCell className="text-right font-mono">
                    {formatCurrency(totals.dr)}
                  </TableCell>
                  <TableCell className="text-right font-mono">
                    {formatCurrency(totals.cr)}
                  </TableCell>
                  <TableCell className="text-right">
                    {isBalanced ? (
                      <span className="text-green-600">✓ BALANCED</span>
                    ) : (
                      <span className="text-destructive">✗ DIFF: {formatCurrency(Math.abs(totals.dr - totals.cr))}</span>
                    )}
                  </TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
};
