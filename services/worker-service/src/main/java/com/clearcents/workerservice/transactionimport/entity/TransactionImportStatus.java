package com.clearcents.workerservice.transactionimport.entity;

public enum TransactionImportStatus {
    QUEUED,
    RUNNING,
    COMPLETED,
    FAILED,
    ABANDONED
}