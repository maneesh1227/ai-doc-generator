import { Component, signal } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { DocService } from './services/doc-service';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, CommonModule, FormsModule],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  topic: string = '';
  pages: number = 2;
  subTopics: string = '';
  includeImages: boolean = true;
  isLoading: boolean = false;

  constructor(private docService: DocService) {}

  onSubmit() {
    if (!this.topic) return;
    this.isLoading = true;

    const requestData = {
      topic: this.topic,
      pages: this.pages,
      subTopics: this.subTopics,
      includeImages: this.includeImages,
    };

    this.docService.generateDocument(requestData).subscribe({
      next: (response: Blob) => {
        const url = window.URL.createObjectURL(response);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${this.topic.replace(/\s/g, '_')}_Docs.pdf`;
        a.click();

        window.URL.revokeObjectURL(url);
        this.isLoading = false;
      },
      error: (Error) => {
        console.error('Download error:', Error);
        alert('Failed to generate. Check console.');
        this.isLoading = false;
      },
    });
  }
}
