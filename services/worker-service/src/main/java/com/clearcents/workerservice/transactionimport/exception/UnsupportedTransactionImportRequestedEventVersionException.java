package com.clearcents.workerservice.transactionimport.exception;

import com.clearcents.eventcontracts.TransactionImportRequestedEvent;

public class UnsupportedTransactionImportRequestedEventVersionException extends RuntimeException {

    public UnsupportedTransactionImportRequestedEventVersionException(int receivedVersion) {
        super(
                "Unsupported transaction-import request event version: "
                        + receivedVersion
                        + ". Supported version: "
                        + TransactionImportRequestedEvent.CURRENT_VERSION
        );
    }
}